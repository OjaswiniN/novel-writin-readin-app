# Account management and safety

Shared account APIs (/api/v1/account):
- POST /password: currentPassword, newPassword. Verify current password, hash new password, revoke all sessions; sign in again.
- POST /logout-all: revoke all sessions.
- POST /deactivate: password. Disable authentication and revoke sessions. Existing published works and group memberships are retained.
- POST /delete: password, confirmation="DELETE". Permanent database deletion, including dependent records. Transfer/delete owned groups first. Other members' messages in those groups are not deleted automatically. Backup retention/deletion policy is not implemented yet.
- POST /feedback: message. Saves feedback for future support dashboard, not email delivery.
- POST /api/v1/auth/reactivate: loginName,password; explicitly restores a deactivated account and issues a fresh session.

Login/reactivate have a DB-backed fixed 15-minute window: 10 attempts per login+remote-address and 100 per remote address. Counters commit even for invalid credentials. Trusted proxy address configuration, distributed edge limits, registration and sensitive-action throttling, attempt-table cleanup, password recovery, email verification, MFA and session-device UI remain pending.

Profile safety APIs (/api/v1/safety/{role}):
- GET / PUT /permissions: dmPolicy, invitePolicy; everyone, following (target follows sender), nobody.
- GET /blocks: paginated by afterRole+afterHandle; PUT/DELETE /blocks/{targetRole}/{handle}. Account-wide blocking is intentional to prevent alternate-profile contact. Removes both directions of follows and prevents new follows, direct-invite requests, new DMs and sending in existing DM threads. Existing chat history remains visible. Previously-issued group invitations, shared group messages, public comments and in-flight actions are not universally filtered by blocks yet.
- POST /reports/profile/{targetRole}/{handle} or /reports/{type}/{targetId}: reason, details. Supported types book, comment, group, group_message, direct_message. Only accessible targets can be reported.
- GET /reports: private report status history, paginated by before + beforeId.

Reading history, library, bookmarks and highlights are private. Profile visibility controls for future public profile presentation are not implemented. Admin review workflow, report/feedback operators, evidence retention policies, terms acceptance and support UI are pending. No production legal/privacy compliance claim.
