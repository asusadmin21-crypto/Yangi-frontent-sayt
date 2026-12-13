# Security Specification & Payload TDD

## 1. Data Invariants
1. Regular students can read/write only their own `/users/{userId}` document and cannot escalate `role` to `'admin'`.
2. Once a student creates `/users/{userId}/testAttempts/{questionId}`, they cannot `update` or `delete` it (preventing re-selecting the correct answer after a wrong answer).
3. Only a verified Admin (`asusadmin21@gmail.com` or an entry in `/admins/{uid}`) can `list` all `/users`, reset attempts, or create/update/delete `/curriculumUpdates`.
4. PII (`email`) in `/users/{userId}` is never readable by other students.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/users/{uid}` -> DENIED
2. Student A `get` or `list` on `/users/{studentB}` -> DENIED
3. Student self-escalation `create` `/users/{uid}` with `role: "admin"` -> DENIED
4. Student `update` `/users/{uid}` modifying `role` -> DENIED
5. Student `update` `/users/{uid}` with ghost field `isBanned: false` -> DENIED
6. Student `update` `/users/{uid}/testAttempts/{qId}` changing `isCorrect: true` -> DENIED
7. Student `delete` `/users/{uid}/testAttempts/{qId}` to retry question -> DENIED
8. Student `create` `/curriculumUpdates/{id}` -> DENIED
9. Unverified email spoofing admin email (`email_verified: false`) -> DENIED
10. Document ID poisoning (`userId` > 128 chars or containing `$`) -> DENIED
11. Client-forged timestamp (`createdAt` != `request.time`) -> DENIED
12. Oversized array (`completedLessons.size() > 100`) -> DENIED
