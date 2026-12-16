## Summary

- What changed and why?

## Verification Checklist

- [ ] `npm run check` passes (`tsc --noEmit`, all `node:test` unit + security suites, and `vite build`)
- [ ] Zero hardcoded keys, client secrets, or tokens (`src/utils/repoSecurity.test.ts`)
- [ ] No `dangerouslySetInnerHTML` or raw `innerHTML` introduced; external URLs pass `sanitizeSafeUrl()`
- [ ] Destructive or external Gmail / Google Calendar mutations remain behind `<ConfirmationModal />`
- [ ] Verified desktop (`1440x900`) and mobile (`390x844`) responsive layout
