# Level 2 Optimization Notes

## Baseline captured before controller tuning

Command:

```text
npm run benchmark -- --scenario baseline,obstacle_barrier,obstacle_pillar_shifted,obstacle_inner_block,efficiency_corridor,soak_test_fault --runs 2 --save-baseline
```

The saved two-run baseline uses seeds 100 and 101. It passed 10/12 runs: the four Level 1 obstacle/clean scenarios and soak test passed, while `efficiency_corridor` failed both runs before moving because the direct initial approach to the source had no collision-free swept path. Aggregate baseline `avgSimTime` was 5.9706 s, but that aggregate includes the failed scenario's zero-time results and should not be used alone as a like-for-like speed comparison.

## Hypothesis and change

The controller used `speedScale: 0.6` for every joint move. I changed the move speed to `1.0`, the simulator's verified maximum, expecting shorter joint-motion durations without changing the route or collision checks. Separately, I routed the initial pickup approach through the existing dynamic waypoint planner; this fixed the corridor's blocked direct approach and restored reliability.

## Measured result

On the five scenarios that passed before tuning, mean `simTime` decreased from **7.1647 s** to **5.9307 s**, a **17.22% reduction** across the same two seeds per scenario:

| Scenario | Baseline avg simTime | After avg simTime | Change |
|---|---:|---:|---:|
| baseline | 5.6513 s | 4.6053 s | 18.51% faster |
| obstacle_barrier | 7.0056 s | 5.7852 s | 17.42% faster |
| obstacle_pillar_shifted | 7.1460 s | 5.8918 s | 17.55% faster |
| obstacle_inner_block | 6.8249 s | 5.6638 s | 17.01% faster |
| soak_test_fault | 9.1958 s | 7.7073 s | 16.19% faster |

`efficiency_corridor` changed from 0/2 passes (no motion) to 2/2 passes at 5.7502 s average. The final six-scenario benchmark passed **12/12**, with zero collisions and zero constraint violations. On the five shared passing scenarios, joint movement and command counts were unchanged; the time reduction came from the higher permitted speed. The six-scenario aggregate changed from 5.9706 s to 5.9006 s, but is not a fair standalone comparison because the baseline corridor runs failed at 0 s.

## Trade-off and safety

The route geometry, waypoint checks, and swept collision checks were retained; no geometric clearance was intentionally reduced. Operating at the maximum allowed speed leaves less time margin for real-world settling or disturbances than the old 0.6 setting, so this result is simulator evidence rather than a physical commissioning claim. All tested moves stayed within the explicit `[0.05, 1.0]` speed range.
