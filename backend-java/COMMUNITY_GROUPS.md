# Community group API

Base: /api/v1/community/{role}/groups, where role is reader or writer.
All requests use account bearer authentication. Membership and invitations are bound to the selected profile; other users see the selected role/handle and membership ID, not the shared account ID.

| Method | Path | Purpose |
|---|---|---|
| POST | / | Create group (feature gated) |
| GET | / | My groups |
| GET | /discover | Public groups |
| GET / PUT / DELETE | /{groupId} | Details / admin edit / owner delete |
| GET | /{groupId}/members | Member directory |
| PUT | /{groupId}/members/{memberId}/role | Owner promotes/demotes admin |
| DELETE | /{groupId}/members/{memberId} | Admin removal (owner protected) |
| POST | /{groupId}/leave | Leave |
| POST | /{groupId}/transfer/{memberId} | Transfer ownership |
| PUT | /{groupId}/mute | Set own muted flag |
| POST | /{groupId}/invitations | Invite by profileRole and handle |
| GET | /invitations | My pending invitations |
| POST | /{groupId}/invitations/accept | Accept invitation |
| DELETE | /{groupId}/invitations/me | Decline invitation |
| POST / DELETE | /{groupId}/invite-link | Rotate/create or revoke link |
| POST | /join-link | Join using {token} |
| POST | /{groupId}/join | Join public group |
| GET | /{groupId}/requests | Admin views pending join requests |
| POST | /{groupId}/requests/{requestId}/approve | Approve |
| DELETE | /{groupId}/requests/{requestId} | Reject |

Group input: name, description, visibility (public/private), approvalRequired, memberInvites.
Member role input: memberRole (admin/member). Mute input: muted (boolean).
Collection endpoints support after UUID and limit (1–100).

Direct invitations need recipient acceptance; if approvalRequired is enabled, every join path requires admin approval. Invite links are random 256-bit tokens stored only as hashes, expire after seven days, and are replaced when a new token is issued. The frontend will package the token into a shareable link; submit it to the API as a request body, not a URL query parameter. Revocation invalidates future use but does not cancel already-submitted join requests.
Groups have a temporary 200-member limit per group. Removal is not a ban; a removed member may rejoin through a valid public or invitation flow. Ownership transfer or group deletion is required before an owner leaves.

Group creation is disabled by default until subscription entitlement enforcement exists. Enable only in development/test via TALEO_COMMUNITY_CREATION_ENABLED=true. This flag allows any authenticated profile to create in that environment; it is not premium verification. Free users can accept invitations and join existing groups.
Group chat, pinned messages, moderation/blocks, notifications, rate limiting, frontend share links and mute enforcement in notification delivery remain future work.
