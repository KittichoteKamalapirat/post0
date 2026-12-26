export interface FoundConversation {
  // The one address of this conversation. The same conversation must come back
  // with the same url every day, it is what "seen before" means.
  url: string;
  title: string;
  snippet: string;
}

export interface ListeningSource {
  identifier: string;
  // Shown to the customer when the source did not answer
  name: string;
  // False without its key
  isEnabled(): boolean;
  // Conversations of the last 7 days about a question, at most 10. An empty
  // list means nothing was found. Throws when the source could not be asked.
  search(question: string): Promise<FoundConversation[]>;
}
