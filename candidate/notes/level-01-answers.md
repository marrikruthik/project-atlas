# Level 1 Engineering Answers

1. **Language & Routing Approach:** I used JavaScript. The controller reads the object, destination, workspace, and obstacle data from the environment, generates waypoint candidates around obstacle boundaries, and uses IK plus swept-collision checks to select a route.

2. **Physical Limits & Swept Collisions:** Swept collision checking mattered most because the simulator checks the full arm and carried module between waypoints, not just the TCP at the endpoints. I check candidate joint-space segments before moving.

3. **Fault & Uncertainty Recovery:** After each close attempt, the controller inspects whether it is holding `EM-01`. If a slip occurs or the object was not grasped, it opens the gripper, returns to the approach pose, and retries; it uses the measured object position without adding an XY offset for sensor noise.

4. **Custom Scenario & Verification:** I added `custom_obstacle_test.json`, which shifts and widens the partition barrier. A tight cluster of obstacles that blocks all sampled waypoint routes could still defeat the planner. I verified the custom scenario with `npm run sim`; the report showed a pass with zero collisions and zero constraint violations.
