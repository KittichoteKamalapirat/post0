---------------------------- MODULE PublishLoop ----------------------------
\* Model of the publish loop in postWorkflowV106
\* (apps/orchestrator/src/workflows/post-workflows/post.workflow.v1.0.6.ts,
\* the `for (let i = 0; i < postsList.length; i++)` loop and blockIfNoAccess).
\*
\* One workflow run publishes a thread: post 1 is the main post (postSocial),
\* posts 2..NPosts are comments (postComment). Every activity the loop awaits
\* can return or throw. A throw here means Temporal's own activity retries
\* (maximumAttempts: 3) are already used up. A provider call either publishes
\* and returns, or throws without publishing.

EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS NPosts,     \* postsList.length
          Iterations  \* iterate.length (5)

Posts == 1..NPosts

VARIABLES
  pc,        \* where the workflow is in the loop body
  i,         \* postsList index, 1-based (code's i + 1)
  k,         \* pass of `for (const _ of iterate)`
  results,   \* postsResults: provider id of each accepted post, by post
             \* (a provider id is its index in sends)
  sends,     \* provider log: one record per post the provider accepted
  recorded,  \* provider id saved by updatePost for each post, 0 = none
  allowed    \* dispatchDecision said 'allowed' since the last provider call

vars == <<pc, i, k, results, sends, recorded, allowed>>

Terminal == {"done", "failed", "blocked"}

Init ==
  /\ pc = "decide"
  /\ i = 1
  /\ k = 1
  /\ results = <<>>
  /\ sends = <<>>
  /\ recorded = [p \in Posts |-> 0]
  /\ allowed = FALSE

\* After `saved`: the next post, or the end of the loop.
NextPost ==
  IF i = NPosts
    THEN /\ pc' = "done"
         /\ UNCHANGED <<i, k>>
    ELSE /\ i' = i + 1
         /\ k' = 1
         /\ pc' = "decide"

\* blockIfNoAccess(): dispatchDecision(post.id)
DecisionAllowed ==
  /\ pc = "decide"
  /\ pc' = "send"
  /\ allowed' = TRUE
  /\ UNCHANGED <<i, k, results, sends, recorded>>

DecisionDenied ==   \* 'inactive' or 'unverified': changeState BLOCKED, return false
  /\ pc = "decide"
  /\ pc' = "blocked"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

DecisionThrows ==
  /\ pc = "decide"
  /\ pc' = "caught"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

\* postComment(postsResults[0].postId,
\*   i === 1 ? undefined : postsResults[i - 1].postId, ...)
\* undefined means the provider replies to the root, postsResults[0].
Parent ==
  IF i = 1 THEN 0 ELSE results[i - 1]

ProviderAccepts ==
  /\ pc = "send"
  /\ sends' = Append(sends, [post |-> i, parent |-> Parent, allowed |-> allowed])
  /\ results' = Append(results, Len(sends) + 1)
  /\ allowed' = FALSE
  /\ pc' = "record"
  /\ UNCHANGED <<i, k, recorded>>

ProviderRefreshToken ==
  /\ pc = "send"
  /\ pc' = "refresh"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

ProviderBadBody ==   \* changeState ERROR, inAppNotification, return false
  /\ pc = "send"
  /\ pc' = "failed"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

ProviderThrows ==
  /\ pc = "send"
  /\ pc' = "caught"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

\* updatePost(postsList[i].id, postsResults[i].postId, ...)
RecordSaved ==
  /\ pc = "record"
  /\ Len(results) >= i
  /\ recorded' = [recorded EXCEPT ![i] = results[i]]
  /\ IF i = 1
       THEN /\ pc' = "notify"
            /\ UNCHANGED <<i, k>>
       ELSE NextPost
  /\ UNCHANGED <<results, sends, allowed>>

RecordThrows ==
  /\ pc = "record"
  /\ pc' = "caught"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

\* inAppNotification after the main post is saved, outside iterate;
\* its own try/catch swallows a throw, so both outcomes go on.
Notify ==
  /\ pc = "notify"
  /\ NextPost
  /\ UNCHANGED <<results, sends, recorded, allowed>>

\* End of one pass of iterate. The next pass skips the provider call when
\* postsResults[i] is set and only retries updatePost. Once iterate runs
\* out, the post was never saved (`!saved`), so the run returns false.
NextPass ==
  IF k < Iterations
    THEN /\ k' = k + 1
         /\ pc' = IF Len(results) >= i THEN "record" ELSE "decide"
         /\ UNCHANGED i
    ELSE /\ pc' = "failed"
         /\ UNCHANGED <<i, k>>

\* catch: any other error -> changeState ERROR, then the for-of goes on
CaughtError ==
  /\ pc = "caught"
  /\ NextPass
  /\ UNCHANGED <<results, sends, recorded, allowed>>

\* catch: refresh_token -> refreshTokenWithCause, then `continue`
RefreshWorks ==
  /\ pc = "refresh"
  /\ NextPass
  /\ UNCHANGED <<results, sends, recorded, allowed>>

RefreshFails ==   \* changeState ERROR, return false
  /\ pc = "refresh"
  /\ pc' = "failed"
  /\ UNCHANGED <<i, k, results, sends, recorded, allowed>>

Finished ==
  /\ pc \in Terminal
  /\ UNCHANGED vars

Next ==
  \/ DecisionAllowed \/ DecisionDenied \/ DecisionThrows
  \/ ProviderAccepts \/ ProviderRefreshToken \/ ProviderBadBody \/ ProviderThrows
  \/ RecordSaved \/ RecordThrows
  \/ Notify
  \/ CaughtError \/ RefreshWorks \/ RefreshFails
  \/ Finished

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
\* Rules

\* Each post of the thread reaches the provider at most once per run.
AtMostOncePerPost ==
  \A p \in Posts : Cardinality({n \in 1..Len(sends) : sends[n].post = p}) <= 1

\* Every provider call follows an 'allowed' Post0 access decision made for it.
EverySendAllowed ==
  \A n \in 1..Len(sends) : sends[n].allowed

\* The provider id saved for a post is the id the provider gave that post.
RecordedIdIsOwn ==
  \A p \in Posts : recorded[p] # 0 => sends[recorded[p]].post = p

\* Each comment replies to the post just before it in the thread.
CommentRepliesToPrevious ==
  \A n \in 1..Len(sends) :
    sends[n].post > 1 => sends[sends[n].parent].post = sends[n].post - 1

\* A run that finishes the loop has saved a provider id for every post.
DoneMeansAllRecorded ==
  pc = "done" => \A p \in Posts : recorded[p] # 0

TypeOK ==
  /\ pc \in {"decide", "send", "record", "notify", "caught", "refresh"} \cup Terminal
  /\ i \in Posts
  /\ k \in 1..Iterations
  /\ allowed \in BOOLEAN
=============================================================================
