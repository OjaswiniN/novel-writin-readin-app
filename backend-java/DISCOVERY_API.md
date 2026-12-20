# Discovery, streak and analytics APIs

All endpoints require shared-account bearer authentication. Base /api/v1.

| Method | Path | Parameters / body |
|---|---|---|
| GET / PUT | /writer/books/{id}/tags | PUT tags (max 10); book must be draft |
| GET | /reader/search/books | q, optional tag, afterScore + afterId, limit |
| GET | /reader/search/authors | q, afterHandle, limit |
| GET / PUT | /reader/discovery/preferences | languages, tags, useFollowing, hideStarted, languageOnly, timezone |
| GET | /reader/recommendations | afterScore + afterId, limit |
| GET | /reader/streak | currentDays, longestDays, totalDays, timezone |
| GET | /reader/streak/calendar | from,to ISO dates |
| DELETE | /reader/streak | clear personal streak |
| GET | /writer/books/{id}/analytics | from,to ISO dates |

Search uses PostgreSQL simple text search with GIN index and weighted title/description, and author handle prefix/display name matching. Only published books and active writer profiles appear in their respective search results; blocked accounts are excluded. No claim about multilingual linguistic accuracy, typo tolerance or external search infrastructure.

Recommendation score: 3 per matching tag, 2 for preferred language, 4 for followed author if enabled. Optional filters for language-only and hide-started. The reader's own books and blocked authors are excluded. Equal scores sort by UUID; preferences and changing data can alter pagination results. Reading history is only used for the explicitly chosen hide-started filter, not publicized. This is deterministic preference-based discovery, not AI emotional/style matching.

A positive recorded reading position creates a private activity day in the reader's selected timezone. Calendar uses inclusive date bounds, max 366 days. Streak counts consecutive days including yesterday if the user hasn't read today. Changing timezone affects future days, not historical dates. Clear streak separately from history. A read day is a progress event, not proof of reading time or book completion.

Writer analytics are own-book only. Date ranges are UTC, inclusive, max 366 days. Unique readers and reader-days are suppressed below five unique readers, and the author's own progress is excluded. Votes and non-deleted comments are totals in the requested period. Deleting reader progress removes corresponding per-book activity days. Counts may change as readers delete activity. Small-sample suppression is a basic safeguard, not a guarantee against statistical inference. No individual reader identity is returned.

No load benchmark, semantic recommendation, genre taxonomy, fuzzy search, translation, charts UI or real-time analytics pipeline yet.

## Live Explore
- GET /reader/discovery/books: optional q, tag, language, author (exact handle); sort newest, relevance, trending, top; afterScore + afterId; limit 1–100.
- GET /reader/discovery/facets: up to 60 published tag and language counts.
- GET /reader/search/authors: empty q browses active authors; username prefixes supported, including @.
- Trending = distinct active non-author voters on published chapters in the last seven days; top = all-time distinct active non-author voters. Anonymous votes contribute only to aggregate counts. Zero-vote books are excluded from ranked lists, and ties are resolved by book ID. No reading progress, history, library or highlight data is used for public rankings. Rankings are live and can move between pages.
- Newest and relevance also show unranked books. Published books are discoverable by signed-in readers; drafts, moderation-blocked books, inactive authors and blocked-account relationships are excluded.
- Genre browsing currently uses author-assigned tags rather than a separate genre taxonomy. Search is lexical, not semantic. No performance benchmark or cached leaderboard yet.

## Reader-managed recommendations
For you now includes matchedTags, languageMatch and followedAuthor explanations, visible only to the authenticated requesting reader. Preferences are saved to the shared account's reader settings; they do not change public discovery, trends or other profiles. Hide-started checks a positive current reading position only if enabled; it is not a public signal. Refine or reset preferences in Explore → For you or reader account settings. Reset clears tags/languages and disables optional signals when saved, preserving timezone. No semantic AI model or reading-history targeting is enabled.

## Private reading activity
GET /reader/activity returns server-local today, Monday week start, active days this week, current/longest/total streak, books with saved progress, saved books, highlights and bookmarks. GET/PUT /reader/activity/settings stores weeklyGoalDays (0=off, 1–7 active days) and IANA timezone without changing discovery tags or language preferences. Existing calendar endpoint supplies month-day activity. DELETE /reader/streak clears only the personal activity calendar/streak; library, current progress, annotations, goal and aggregate author analytics are unaffected. A positive progress event counts once per local day, not elapsed reading minutes or a completed book. Timezone changes do not recalculate recorded days. No public profile exposes these fields.

## Writer chapter engagement and cohort reach
GET /writer/books/{id}/analytics/chapters accepts UTC inclusive from/to, afterOrdinal (default 0), limit 1–100. Returns published chapter titles, votes and non-deleted comment totals, qualifying unique-reader counts, openingChapterCohort, cohortReached and cohortReachPercent. Cohort = readers recording positive progress on the first published chapter within the requested range; reach = cohort members recording positive progress on this chapter on the same or a later UTC day in that range. Not exact session retention or proof of chapter completion. No historical backfill—chapter tracking starts with V15. Book-level audience analytics remain available from earlier tracking. The author's own progress is not counted. Deletion of reading history for a book deletes that reader’s associated chapter audience events; account deletion cascades. Small groups (<5) and small complementary dropoffs (1–4) suppress reach values; nullable metrics are not zero. Thresholding is a basic guard, not differential privacy or a guarantee against statistical inference. All reports are authenticated and restricted to the owner. No identity, individual timeline, private library or annotation data is returned.
