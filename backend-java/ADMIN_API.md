# Administrative API

Base /api/v1/admin. Every request must have an authenticated active account with an operator-provisioned admin_staff row. Ordinary reader/writer profiles never grant privileged access. There is no public staff creation endpoint; a database operator must provision/revoke staff after verifying the intended staff account. CI fixtures grant temporary roles only in test databases. Do not grant staff roles to arbitrary registered users. Production should use dedicated staff identities, MFA, short-lived admin sessions and a separate administrative network/access layer.

| Method | Path | Role |
|---|---|---|
| GET | /me, /metrics | admin, moderator |
| GET | /users | admin |
| POST | /users/{id}/suspend, /restore | admin |
| GET | /books | admin, moderator |
| POST | /books/{id}/block, /restore | admin, moderator |
| GET | /reports | admin, moderator |
| GET | /reports/{id}/evidence | admin, moderator (audited) |
| PUT | /reports/{id}/status | admin, moderator |
| POST | /reports/{id}/hide-content | admin, moderator |
| GET | /feedback | admin |
| PUT | /feedback/{id}/status | admin |
| GET | /audit | admin |

All mutations require a nonblank reason up to 500 characters. Report status input: reviewing, resolved, dismissed; terminal reports cannot reopen. Feedback status: reviewing, resolved. User/book lists use after UUID; reports/feedback/audit use before timestamp + beforeId; limit 1–100. Metrics are database counts, not a live performance benchmark.

Suspension revokes all sessions and prevents normal sign-in and self-reactivation; only admin restore lifts it. Staff accounts cannot be suspended through this API. Published works remain published unless separately moderated. Book blocking unpublishes and locks publication; restoration clears the lock but does not automatically republish. Drafts are retained.

Report evidence returns only the reported item and subject account ID where available, including a reported anonymous comment or individual reported private message. It does not expose arbitrary reading histories or entire private chats. Evidence access and moderation changes are audited. Evidence is live, not immutable: if a target is deleted, content may no longer be available. The hide-content action supports reported comments/group messages/DMs; books have separate moderation controls. Group-wide bans, appeals, legal hold, staff notifications, evidence snapshot retention, role provisioning UI and end-user moderation notices are future work.

Staff audit entries cannot be edited via the API; database-level tamper resistance and audit export/retention still require deployment controls. Admin UI, MFA, dedicated staff authentication and production access hardening are pending.
