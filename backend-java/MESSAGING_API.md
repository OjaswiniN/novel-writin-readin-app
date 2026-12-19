# Messaging and notifications

Base /api/v1/chat/{role}, reader or writer, bearer authenticated.

| Method | Path | Purpose |
|---|---|---|
| GET / POST | /direct | List threads / request a thread with role and handle |
| POST | /direct/{threadId}/decision | Invitee accepts or declines (accept boolean) |
| GET / POST | /direct/{threadId}/messages | History / send body |
| DELETE | /direct/{threadId}/messages/{messageId} | Delete your message |
| GET / POST | /groups/{groupId}/messages | History / send body |
| DELETE | /groups/{groupId}/messages/{messageId} | Delete own or admin moderate |
| PUT | /groups/{groupId}/pins/{messageId} | Admin pins message |
| GET / DELETE | /groups/{groupId}/pin | Read / admin unpin |
| GET | /notifications | category, unreadOnly, before + beforeId, limit |
| GET | /notifications/unread-count | Own unread count |
| PUT | /notifications/{noticeId}/read | Mark own notice read |
| PUT | /notifications/read-all | Mark all active profile notices read |
| GET | /notification-preferences | Per-category preferences |
| PUT | /notification-preferences/{category} | inApp, email booleans |

Message feeds use before timestamp + beforeId UUID (both or neither); thread list uses after UUID. Limits 1–100. Text only; render as text, not HTML.

DM requests must be accepted by the invited profile before either side sends messages. Declined requests cannot reopen yet. DMs across reader/writer profiles are supported, but each inbox is scoped to that selected profile. Account IDs are not serialized. DMs are private through access controls, not end-to-end encrypted.

Group membership is checked for each chat operation. Members can read existing group history, including messages before joining. Removed members lose API access. One pinned message per group, admin controlled; deleting it unpins it. Muted members still see chat messages, but no new group-message or group-mention inbox notices.

Notifications are persisted transactionally for follows, comments, replies, awards, votes, group invitations, DMs, group messages and mentions. Mentions use explicit @reader:handle or @writer:handle syntax (up to ten distinct recipients per item), with group mentions restricted to members. Anonymous interactions do not reveal actor account identity through notices. Follow notices are generic and have an opaque event ID, not a participant account identifier. Notification preferences affect future in-app notifications; email preferences are stored only.

Real-time WebSocket delivery, actual email/push sending, encryption-at-rest deployment configuration, blocking/reporting, per-user DM privacy controls, attachment uploads and notification retention remain future work.
