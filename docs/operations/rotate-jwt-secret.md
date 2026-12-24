# Replace JWT_SECRET

`JWT_SECRET` signs sign-in sessions and also encrypts values in the database: workspace API keys, OAuth client secrets and MCP access and refresh tokens. Changing it alone breaks all of those, including the ChatGPT and Claude connections.

While `JWT_SECRET_PREVIOUS` is set, the backend re-encrypts those values with the new secret on boot, before it accepts requests (`SecretRotationService`).

1. Back up Postgres in Railway.
2. In the Post0 service variables, copy the current `JWT_SECRET` value into a new variable `JWT_SECRET_PREVIOUS`.
3. Set `JWT_SECRET` to the output of `openssl rand -hex 32`.
4. Deploy both changes together. The backend log shows one `JWT_SECRET rotation` line per column, with how many values moved.
5. Sign in, and check that a connected MCP client still works.
6. Restart the service once with `JWT_SECRET_PREVIOUS` still set. This moves anything the old deployment wrote while the new one was starting. The log should show nothing left to move.
7. Delete `JWT_SECRET_PREVIOUS` and deploy again.

Everyone has to sign in again. Open password reset links, team invites and unused redeem codes stop working.

To undo it, swap the two values and deploy.

Not covered: Nostr and old Skool channels keep a credential signed with `JWT_SECRET` and have to be reconnected. Post0 does not offer either platform.

When you add a column that uses `AuthService.fixedEncryption`, add it to `ENCRYPTED_COLUMNS` in `secret-rotation.repository.ts`.
