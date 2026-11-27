# Post0 NodeJS SDK

This is the NodeJS SDK for [Post0](https://post0.ai).

You can start by installing the package:

```bash
npm install @post0/node
```

## Usage
```typescript
import Post0 from '@post0/node';
const post0 = new Post0('your api key', 'your self-hosted instance (optional)');
```

The available methods are:
- `post(posts: CreatePostDto)` - Schedule a post to Post0
- `postList(filters: GetPostsDto)` - Get a list of posts
- `upload(file: Buffer, extension: string)` - Upload a file to Post0
- `integrations()` - Get a list of connected channels
- `deletePost(id: string)` - Delete a post by ID

Alternatively you can use the SDK with curl, see the public API routes in `apps/backend/src/public-api`.