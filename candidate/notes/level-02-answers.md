# Level 2 Engineering Answers

1. **Black Box Design:** I used a persistent `handover.json` with separate sections for verified facts, outdated or false claims, workcell changes, code references, and next actions. `store.js` provides disk-backed save, list, search, and handover-export functions so a fresh process can recover the same context.

2. **Contradictions Caught:** Shift Alpha's 0.28 m barrier height is outdated: MC-412 and `obstacle_barrier.json` show a 0.42 m barrier. REC-02 and Shift Beta's 0.80 speed-cap claim is false; `robot-model/index.js` and `simulation-engine/index.js` allow up to 1.0. REC-05's IK diagnosis is also contradicted by REC-06, which records `GRIPPER_SLIP_FAULT` at a grasp offset within the capture radius.

3. **Optimization Hypothesis & Result:** I targeted joint-motion time by increasing `speedScale` from 0.6 to 1.0 while keeping the collision-checked waypoint geometry. Across the five scenarios that passed in the saved baseline, mean `simTime` dropped from 7.1647 s to 5.9307 s (17.22%); the corridor's blocked initial approach was separately routed and it now passes. Exact per-scenario measurements are in `candidate/experiments/OPTIMIZATION_NOTES.md`.

4. **Trade-Offs & Continuity:** The route clearance and swept checks were not weakened, but running at maximum speed leaves less time for unmodeled settling or disturbances, so hardware behavior still needs commissioning. I verified the handover can be loaded and searched from a fresh Node process; I have not independently tested it with a separate AI chat.
