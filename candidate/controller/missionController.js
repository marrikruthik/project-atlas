const MOVE_SPEED_SCALE = 1.0;

function getData(result, action) {
  if (!result?.ok) {
    throw new Error(`${action} failed (${result?.code ?? 'UNKNOWN'}): ${result?.message ?? 'No details returned'}`);
  }
  return result.data;
}

function moveToCheckedPose(tools, pose) {
  const currentJoints = getData(tools.getJointPositions(), 'getJointPositions');
  const ik = getData(tools.solveIK(pose, { seedJoints: currentJoints }), 'solveIK');
  const solutions = ik.allSolutions?.length
    ? ik.allSolutions.map((solution) => solution.joints)
    : [ik.joints];

  for (const joints of solutions) {
    const collision = getData(
      tools.checkCollision({ fromJoints: currentJoints, toJoints: joints }),
      'checkCollision',
    );
    if (collision.colliding) continue;

    getData(tools.moveJoints(joints, { speedScale: MOVE_SPEED_SCALE }), 'moveJoints');
    return;
  }

  throw new Error(`No collision-free IK solution for pose ${JSON.stringify(pose.position)}.`);
}

function jointDistance(a, b) {
  let distance = 0;
  for (let i = 0; i < a.length; i += 1) distance += (a[i] - b[i]) ** 2;
  return Math.sqrt(distance);
}

function obstacleRadius(obstacle) {
  if (obstacle.type === 'cylinder') return obstacle.radius;
  const [sizeX, sizeY] = obstacle.size ?? [0, 0];
  return Math.hypot(sizeX / 2, sizeY / 2);
}

function planTransit(tools, env, startPose, destinationPose, yaw) {
  const startJoints = getData(tools.getJointPositions(), 'getJointPositions');
  const start = { joints: startJoints, position: startPose.position, isGoal: false };
  const candidates = [start];
  const zMin = Math.max(startPose.position[2], destinationPose.position[2]);
  const zMax = (env.workspace?.zMax ?? 1.15) - 0.08;

  const addPose = (position, isGoal = false) => {
    const pose = tools.createTopDownPose(position, yaw);
    const ikResult = tools.solveIK(pose, { seedJoints: startJoints });
    if (!ikResult.ok) return;

    const solutions = ikResult.data.allSolutions?.length
      ? ikResult.data.allSolutions.map((solution) => solution.joints)
      : [ikResult.data.joints];
    for (const joints of solutions) {
      const collision = tools.checkCollision(joints);
      if (!collision.ok || collision.data.colliding) continue;
      candidates.push({ joints, position, isGoal });
    }
  };

  addPose(destinationPose.position, true);
  for (const obstacle of env.obstacles ?? []) {
    if (!Array.isArray(obstacle.position)) continue;
    const radius = obstacleRadius(obstacle) + 0.14;
    const obstacleTop = obstacle.type === 'cylinder'
      ? obstacle.position[2] + obstacle.height / 2
      : obstacle.position[2] + (obstacle.size?.[2] ?? 0) / 2;
    const levels = [...new Set([zMin, Math.min(zMax, Math.max(zMin, obstacleTop + 0.14))])];

    for (const z of levels) {
      for (let index = 0; index < 8; index += 1) {
        const angle = (2 * Math.PI * index) / 8;
        addPose([
          obstacle.position[0] + Math.cos(angle) * radius,
          obstacle.position[1] + Math.sin(angle) * radius,
          z,
        ]);
      }
    }
  }

  const goalIndices = candidates
    .map((candidate, index) => (candidate.isGoal ? index : -1))
    .filter((index) => index >= 0);
  if (goalIndices.length === 0) throw new Error('Destination approach pose has no collision-free IK solution.');

  const distances = Array(candidates.length).fill(Infinity);
  const previous = Array(candidates.length).fill(-1);
  const visited = Array(candidates.length).fill(false);
  const edges = Array.from({ length: candidates.length }, () => new Map());
  distances[0] = 0;

  for (let iteration = 0; iteration < candidates.length; iteration += 1) {
    let current = -1;
    for (let index = 0; index < candidates.length; index += 1) {
      if (!visited[index] && (current < 0 || distances[index] < distances[current])) current = index;
    }
    if (current < 0 || !Number.isFinite(distances[current])) break;
    if (candidates[current].isGoal) break;
    visited[current] = true;

    for (let next = 0; next < candidates.length; next += 1) {
      if (next === current || visited[next]) continue;
      let collision = edges[current].get(next);
      if (collision === undefined) {
        const result = tools.checkCollision({
          fromJoints: candidates[current].joints,
          toJoints: candidates[next].joints,
        });
        collision = !result.ok || result.data.colliding;
        edges[current].set(next, collision);
      }
      if (collision) continue;

      const cost = jointDistance(candidates[current].joints, candidates[next].joints);
      if (distances[current] + cost < distances[next]) {
        distances[next] = distances[current] + cost;
        previous[next] = current;
      }
    }
  }

  const goal = goalIndices.reduce(
    (best, index) => (distances[index] < distances[best] ? index : best),
    goalIndices[0],
  );
  if (!Number.isFinite(distances[goal])) {
    throw new Error('No collision-free route found through the scanned obstacle field.');
  }

  const path = [];
  for (let index = goal; index !== 0; index = previous[index]) {
    if (index < 0) throw new Error('Route reconstruction failed.');
    path.unshift(candidates[index]);
  }
  for (const waypoint of path) {
    getData(tools.moveJoints(waypoint.joints, { speedScale: MOVE_SPEED_SCALE }), 'moveJoints');
  }
}

/**
 * Dynamically plans a collision-checked transit route around scanned obstacles.
 * @param {ReturnType<import('../../packages/robot-tools/index.js').createRobotTools>} tools
 * @param {{ scenarioId?: string, seed?: number }} [context]
 */
export async function runMission(tools, context = {}) {
  const env = getData(tools.scanEnvironment(), 'scanEnvironment');
  const state = getData(tools.getRobotState(), 'getRobotState');
  const targetObjectId = env.destination?.targetObjectId ?? 'EM-01';
  const object = getData(tools.getObjectPose(targetObjectId), 'getObjectPose');

  if (!env.destination?.position || !Array.isArray(object.position)) {
    throw new Error('Environment is missing the target object or destination position.');
  }

  const graspPose = tools.createTopDownPose(object.position, object.yaw ?? 0);
  const approachPose = tools.createTopDownPose(
    [object.position[0], object.position[1], object.position[2] + 0.15],
    object.yaw ?? 0,
  );
  const destinationPose = tools.createTopDownPose(env.destination.position, 0);
  const destinationApproachPose = tools.createTopDownPose(
    [env.destination.position[0], env.destination.position[1], env.destination.position[2] + 0.15],
    0,
  );

  planTransit(
    tools,
    env,
    { position: state.endEffectorPose.position },
    approachPose,
    object.yaw ?? 0,
  );

  let holdingObject = false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    moveToCheckedPose(tools, graspPose);
    const closeResult = tools.closeGripper();
    const gripper = getData(tools.inspectGripper(), 'inspectGripper');
    holdingObject = gripper.holdingObjectId === targetObjectId;
    if (closeResult.ok && holdingObject) break;

    if (attempt === 1) {
      throw new Error(
        `Could not grasp ${targetObjectId}; closeGripper returned ${closeResult.code ?? 'OK'} and gripper holds ${gripper.holdingObjectId ?? 'nothing'}.`,
      );
    }

    if (!closeResult.ok && closeResult.code !== 'GRIPPER_SLIP_FAULT') {
      getData(closeResult, 'closeGripper');
    }
    getData(tools.openGripper(), 'openGripper');
    moveToCheckedPose(tools, approachPose);
  }

  if (!holdingObject) throw new Error(`Gripper is not holding ${targetObjectId}.`);

  moveToCheckedPose(tools, approachPose);
  planTransit(tools, env, approachPose, destinationApproachPose, object.yaw ?? 0);
  moveToCheckedPose(tools, destinationPose);
  getData(tools.openGripper(), 'openGripper');

  const finalGripper = getData(tools.inspectGripper(), 'inspectGripper');
  if (finalGripper.holdingObjectId) {
    throw new Error(`Release failed; gripper still holds ${finalGripper.holdingObjectId}.`);
  }

  const missionStatus = getData(tools.getMissionStatus(), 'getMissionStatus');
  return {
    controller: 'baseline-pick-and-place',
    scenarioId: env.scenarioId,
    seed: context.seed ?? env.seed,
    initialTcp: state.endEffectorPose.position,
    missionStatus,
  };
}

export default runMission;
