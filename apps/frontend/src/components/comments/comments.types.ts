export interface CommentChannel {
  id: string;
  name: string;
  picture: string | null;
  identifier: string;
  replyMaxLength?: number;
  // its comments could not be read this time
  failed: boolean;
}

export interface CommentReply {
  id: string;
  text: string;
  author: string;
  own: boolean;
  createdAt: string;
}

export interface Conversation extends CommentReply {
  channel: string;
  post: { id: string; text: string; url: string };
  replies: CommentReply[];
  waiting: boolean;
  lastAt: string;
}

export interface CommentsPage {
  channels: CommentChannel[];
  platforms: string[];
  comments: Conversation[];
}
