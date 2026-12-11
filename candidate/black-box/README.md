# Engineering Black Box

`handover.json` is the persistent, structured source of truth for verified limits,
stale or contradicted shift claims, workcell changes, relevant code, and next
actions. The citations point to the source records and implementation files.

Use the lookup helpers from Node:

```js
import { listEntries, queryEntries, exportHandover } from './candidate/black-box/store.js';

const faults = await queryEntries({ text: 'gripper slip' });
const handover = await exportHandover();
console.log(faults.entries, handover.summary);
```

`saveEntry()` persists additional classified entries to `handover.json`; allowed
categories are `verifiedFacts`, `outdatedOrFalseClaims`, `workcellChanges`,
`codeMap`, and `nextActions`.
