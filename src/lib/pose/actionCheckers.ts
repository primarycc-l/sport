import { POSE_LANDMARKS } from './landmarks';

export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

/**
 * 计算三点之间的夹角 (角度制)
 * @param p1 起点
 * @param p2 顶点 (角的顶点)
 * @param p3 终点
 * @returns 角度 0-180
 */
export function calculateAngle(
  p1: PoseLandmark,
  p2: PoseLandmark,
  p3: PoseLandmark
): number {
  const v1 = { x: p1.x - p2.x, y: p1.y - p2.y };
  const v2 = { x: p3.x - p2.x, y: p3.y - p2.y };

  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
  const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);

  if (mag1 === 0 || mag2 === 0) return 0;

  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  const angle = (Math.acos(cos) * 180) / Math.PI;
  return angle;
}

/**
 * 计算两点之间的距离 (归一化坐标)
 */
export function calculateDistance(
  p1: PoseLandmark,
  p2: PoseLandmark
): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 计算身体躯干与垂直线的夹角 (前倾角度)
 */
export function calculateTorsoAngle(landmarks: PoseLandmark[]): number {
  const shoulderMid = {
    x: (landmarks[POSE_LANDMARKS.LEFT_SHOULDER].x + landmarks[POSE_LANDMARKS.RIGHT_SHOULDER].x) / 2,
    y: (landmarks[POSE_LANDMARKS.LEFT_SHOULDER].y + landmarks[POSE_LANDMARKS.RIGHT_SHOULDER].y) / 2,
    z: 0,
  };
  const hipMid = {
    x: (landmarks[POSE_LANDMARKS.LEFT_HIP].x + landmarks[POSE_LANDMARKS.RIGHT_HIP].x) / 2,
    y: (landmarks[POSE_LANDMARKS.LEFT_HIP].y + landmarks[POSE_LANDMARKS.RIGHT_HIP].y) / 2,
    z: 0,
  };
  // 垂直线参考点
  const verticalRef = { x: hipMid.x, y: hipMid.y - 0.5, z: 0 };
  return calculateAngle(verticalRef, hipMid, shoulderMid);
}

/**
 * 检查关键点可见性
 */
export function isVisible(landmark: PoseLandmark, threshold = 0.5): boolean {
  return (landmark.visibility ?? 1) >= threshold;
}

// ==================== 各动作判断函数 ====================

export interface ActionResult {
  isCorrect: boolean;
  score: number; // 0-100
  feedback: string; // 中文反馈
}

// 篮球 - 原地运球: 手腕高度低于髋部
export function checkBasketballDribble(landmarks: PoseLandmark[]): ActionResult {
  const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
  const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];

  const hipY = (leftHip.y + rightHip.y) / 2;
  const wristY = (leftWrist.y + rightWrist.y) / 2;

  // y 坐标向下增加, 手腕 y > 髋部 y 表示手腕在下方
  const diff = wristY - hipY;

  if (diff > 0.05) {
    return { isCorrect: true, score: Math.min(100, 70 + diff * 100), feedback: '✅ 运球姿势标准！继续保持' };
  }
  return { isCorrect: false, score: Math.max(30, 60 + diff * 200), feedback: '⚠️ 手腕再压低一点，低于髋部' };
}

// 篮球 - 投篮预备: 手肘角度 80°-110°
export function checkBasketballShoot(landmarks: PoseLandmark[]): ActionResult {
  const leftElbowAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.LEFT_SHOULDER],
    landmarks[POSE_LANDMARKS.LEFT_ELBOW],
    landmarks[POSE_LANDMARKS.LEFT_WRIST]
  );
  const rightElbowAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.RIGHT_SHOULDER],
    landmarks[POSE_LANDMARKS.RIGHT_ELBOW],
    landmarks[POSE_LANDMARKS.RIGHT_WRIST]
  );

  const avgAngle = (leftElbowAngle + rightElbowAngle) / 2;
  const target = 95;
  const tolerance = 15;
  const diff = Math.abs(avgAngle - target);

  if (diff <= tolerance) {
    return { isCorrect: true, score: Math.round(100 - (diff / tolerance) * 15), feedback: '✅ 投篮预备姿势很棒！' };
  }
  return {
    isCorrect: false,
    score: Math.max(40, Math.round(85 - diff)),
    feedback: avgAngle > target ? '⚠️ 手肘再弯一点' : '⚠️ 手肘再打开一点',
  };
}

// 篮球 - 传球手型: 双手在胸前区域，两手距离适中
export function checkBasketballPass(landmarks: PoseLandmark[]): ActionResult {
  const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
  const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const nose = landmarks[POSE_LANDMARKS.NOSE];

  const shoulderWidth = calculateDistance(leftShoulder, rightShoulder);
  const handDistance = calculateDistance(leftWrist, rightWrist);
  const midHandY = (leftWrist.y + rightWrist.y) / 2;

  // 双手距离在 0.3-0.8 肩宽之间，高度在鼻子和肩之间
  const distanceOk = handDistance > shoulderWidth * 0.2 && handDistance < shoulderWidth * 0.8;
  const heightOk = midHandY > nose.y && midHandY < leftShoulder.y + shoulderWidth * 0.3;

  if (distanceOk && heightOk) {
    return { isCorrect: true, score: 90, feedback: '✅ 传球手型正确！' };
  }
  return {
    isCorrect: false,
    score: 55,
    feedback: !heightOk ? '⚠️ 双手举到胸前位置' : '⚠️ 两手距离再近一点',
  };
}

// 足球 - 原地踩球: 单脚抬起，脚踝高度在膝盖与脚踝之间
export function checkFootballTap(landmarks: PoseLandmark[]): ActionResult {
  const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
  const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
  const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
  const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];

  // 找抬起的脚 (y 值较小 = 位置较高)
  const higherAnkle = leftAnkle.y < rightAnkle.y ? leftAnkle : rightAnkle;
  const lowerAnkle = leftAnkle.y < rightAnkle.y ? rightAnkle : leftAnkle;
  const higherKnee = leftAnkle.y < rightAnkle.y ? leftKnee : rightKnee;

  const liftHeight = lowerAnkle.y - higherAnkle.y;
  const kneeHeight = lowerAnkle.y - higherKnee.y;
  const ratio = liftHeight / kneeHeight;

  if (ratio > 0.2 && ratio < 0.8) {
    return { isCorrect: true, score: Math.round(70 + ratio * 40), feedback: '✅ 踩球动作标准！' };
  }
  return {
    isCorrect: false,
    score: Math.max(40, Math.round(ratio * 80)),
    feedback: ratio < 0.2 ? '⚠️ 脚再抬高一点' : '⚠️ 脚抬太高了，轻踩球',
  };
}

// 足球 - 脚内侧传球: 支撑腿微屈，踢球腿外展
export function checkFootballInsidePass(landmarks: PoseLandmark[]): ActionResult {
  const leftKneeAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.LEFT_HIP],
    landmarks[POSE_LANDMARKS.LEFT_KNEE],
    landmarks[POSE_LANDMARKS.LEFT_ANKLE]
  );
  const rightKneeAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.RIGHT_HIP],
    landmarks[POSE_LANDMARKS.RIGHT_KNEE],
    landmarks[POSE_LANDMARKS.RIGHT_ANKLE]
  );

  // 一条腿较直 (支撑腿 > 150°)，另一条腿弯曲 (踢球腿 100°-140°)
  const straightLeg = Math.max(leftKneeAngle, rightKneeAngle);
  const bentLeg = Math.min(leftKneeAngle, rightKneeAngle);

  if (straightLeg > 150 && bentLeg > 100 && bentLeg < 150) {
    return { isCorrect: true, score: 88, feedback: '✅ 脚内侧传球姿势正确！' };
  }
  return {
    isCorrect: false,
    score: 55,
    feedback: straightLeg < 150 ? '⚠️ 支撑腿再伸直一点' : '⚠️ 踢球腿弯曲，脚内侧对准',
  };
}

// 足球 - 停球站位: 双脚间距约肩宽，膝盖微曲
export function checkFootballStop(landmarks: PoseLandmark[]): ActionResult {
  const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
  const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
  const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];

  const shoulderWidth = calculateDistance(leftShoulder, rightShoulder);
  const footDistance = calculateDistance(leftAnkle, rightAnkle);
  const leftKneeAngle = calculateAngle(leftShoulder, leftKnee, leftAnkle);
  const rightKneeAngle = calculateAngle(rightShoulder, rightKnee, rightAnkle);

  const distanceRatio = footDistance / shoulderWidth;
  const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;

  const distanceOk = distanceRatio > 0.8 && distanceRatio < 1.8;
  const kneeOk = avgKneeAngle > 150 && avgKneeAngle < 175;

  if (distanceOk && kneeOk) {
    return { isCorrect: true, score: 90, feedback: '✅ 停球站位标准！' };
  }
  return {
    isCorrect: false,
    score: 50,
    feedback: !distanceOk ? '⚠️ 双脚打开与肩同宽' : '⚠️ 膝盖微微弯曲',
  };
}

// 田径 - 高抬腿: 膝盖抬起高度 ≥ 髋部
export function checkAthleticsHighKnee(landmarks: PoseLandmark[]): ActionResult {
  const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
  const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];

  const hipY = (leftHip.y + rightHip.y) / 2;
  const higherKneeY = Math.min(leftKnee.y, rightKnee.y); // y 小 = 位置高

  // 膝盖高于髋部 (kneeY < hipY)
  const diff = hipY - higherKneeY; // 正值表示膝盖高于髋

  if (diff > 0) {
    return { isCorrect: true, score: Math.min(100, 75 + diff * 150), feedback: '✅ 高抬腿很棒！继续加油' };
  }
  return {
    isCorrect: false,
    score: Math.max(30, 70 + diff * 200),
    feedback: '⚠️ 膝盖再抬高，要超过髋部！',
  };
}

// 田径 - 弓步压腿: 前腿膝盖角 80°-100°，后腿伸直
export function checkAthleticsLunge(landmarks: PoseLandmark[]): ActionResult {
  const leftKneeAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.LEFT_HIP],
    landmarks[POSE_LANDMARKS.LEFT_KNEE],
    landmarks[POSE_LANDMARKS.LEFT_ANKLE]
  );
  const rightKneeAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.RIGHT_HIP],
    landmarks[POSE_LANDMARKS.RIGHT_KNEE],
    landmarks[POSE_LANDMARKS.RIGHT_ANKLE]
  );

  const bentLeg = Math.min(leftKneeAngle, rightKneeAngle);
  const straightLeg = Math.max(leftKneeAngle, rightKneeAngle);

  const bentOk = bentLeg > 70 && bentLeg < 110;
  const straightOk = straightLeg > 140;

  if (bentOk && straightOk) {
    return { isCorrect: true, score: 92, feedback: '✅ 弓步压腿标准！' };
  }
  return {
    isCorrect: false,
    score: 55,
    feedback: !bentOk ? '⚠️ 前腿膝盖弯曲约90度' : '⚠️ 后腿再伸直一点',
  };
}

// 田径 - 起跑预备: 身体前倾，躯干与地面约45°
export function checkAthleticsStart(landmarks: PoseLandmark[]): ActionResult {
  const torsoAngle = calculateTorsoAngle(landmarks);

  if (torsoAngle > 25 && torsoAngle < 65) {
    return { isCorrect: true, score: Math.round(90 - Math.abs(torsoAngle - 45) * 0.8), feedback: '✅ 起跑预备姿势标准！' };
  }
  return {
    isCorrect: false,
    score: Math.max(40, Math.round(80 - Math.abs(torsoAngle - 45))),
    feedback: torsoAngle < 25 ? '⚠️ 身体再前倾一点' : '⚠️ 身体不要太前倾',
  };
}

// 书法 - 坐姿端正: 肩膀与耳朵垂直对齐
export function checkCalligraphyPosture(landmarks: PoseLandmark[]): ActionResult {
  const leftEar = landmarks[POSE_LANDMARKS.LEFT_EAR];
  const rightEar = landmarks[POSE_LANDMARKS.RIGHT_EAR];
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];

  const earMidX = (leftEar.x + rightEar.x) / 2;
  const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderWidth = calculateDistance(leftShoulder, rightShoulder);

  const offsetRatio = Math.abs(earMidX - shoulderMidX) / shoulderWidth;

  if (offsetRatio < 0.15) {
    return { isCorrect: true, score: Math.round(95 - offsetRatio * 100), feedback: '✅ 坐姿非常端正！' };
  }
  return {
    isCorrect: false,
    score: Math.max(40, Math.round(80 - offsetRatio * 200)),
    feedback: '⚠️ 腰背挺直，肩膀对齐耳朵',
  };
}

// 书法 - 握笔角度: 手臂与桌面夹角约 45°-60°
export function checkCalligraphyGrip(landmarks: PoseLandmark[]): ActionResult {
  // 用前臂与水平线的夹角估算
  const leftForearmAngle = calculateAngle(
    { x: landmarks[POSE_LANDMARKS.LEFT_ELBOW].x + 0.3, y: landmarks[POSE_LANDMARKS.LEFT_ELBOW].y, z: 0 },
    landmarks[POSE_LANDMARKS.LEFT_ELBOW],
    landmarks[POSE_LANDMARKS.LEFT_WRIST]
  );
  const rightForearmAngle = calculateAngle(
    { x: landmarks[POSE_LANDMARKS.RIGHT_ELBOW].x - 0.3, y: landmarks[POSE_LANDMARKS.RIGHT_ELBOW].y, z: 0 },
    landmarks[POSE_LANDMARKS.RIGHT_ELBOW],
    landmarks[POSE_LANDMARKS.RIGHT_WRIST]
  );

  const avgAngle = (leftForearmAngle + rightForearmAngle) / 2;
  const target = 50;
  const diff = Math.abs(avgAngle - target);

  if (diff < 20) {
    return { isCorrect: true, score: Math.round(95 - diff * 1.5), feedback: '✅ 握笔角度正确！' };
  }
  return {
    isCorrect: false,
    score: Math.max(40, Math.round(80 - diff)),
    feedback: avgAngle < target ? '⚠️ 手臂再抬高一点' : '⚠️ 手臂放低一些',
  };
}

// 书法 - 胸口距离: 肩膀与身体前方距离 (用肩髋垂直比估算)
export function checkCalligraphyDistance(landmarks: PoseLandmark[]): ActionResult {
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];

  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipY = (leftHip.y + rightHip.y) / 2;
  const torsoHeight = hipY - shoulderY;

  // 估算: 躯干长度适中，不过分前倾
  const torsoAngle = calculateTorsoAngle(landmarks);

  if (torsoAngle < 15) {
    return { isCorrect: true, score: 90, feedback: '✅ 胸口离桌距离正确！' };
  }
  return {
    isCorrect: false,
    score: Math.max(40, Math.round(90 - torsoAngle * 2)),
    feedback: '⚠️ 坐直一点，胸口离桌一拳距离',
  };
}

// 书法三项同时检测结果
export interface CalligraphyMultiResult {
  posture: ActionResult;
  grip: ActionResult;
  distance: ActionResult;
  allCorrect: boolean;
  overallScore: number;
}

// 书法 - 同时检测三项（坐姿、握笔、距离）
export function checkCalligraphyAll(landmarks: PoseLandmark[]): CalligraphyMultiResult {
  const posture = checkCalligraphyPosture(landmarks);
  const grip = checkCalligraphyGrip(landmarks);
  const distance = checkCalligraphyDistance(landmarks);

  const allCorrect = posture.isCorrect && grip.isCorrect && distance.isCorrect;
  const overallScore = Math.round((posture.score + grip.score + distance.score) / 3);

  return { posture, grip, distance, allCorrect, overallScore };
}

// 锻炼 - 俯卧撑: 身体成直线，手肘弯曲约 90°
export function checkExercisePushup(landmarks: PoseLandmark[]): ActionResult {
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
  const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

  // 身体直线度: 肩-髋-踝角度接近 180°
  const leftBodyAngle = calculateAngle(leftShoulder, leftHip, leftAnkle);
  const rightBodyAngle = calculateAngle(rightShoulder, rightHip, rightAnkle);
  const avgBodyAngle = (leftBodyAngle + rightBodyAngle) / 2;

  // 手肘角度
  const leftElbowAngle = calculateAngle(
    leftShoulder,
    landmarks[POSE_LANDMARKS.LEFT_ELBOW],
    landmarks[POSE_LANDMARKS.LEFT_WRIST]
  );
  const rightElbowAngle = calculateAngle(
    rightShoulder,
    landmarks[POSE_LANDMARKS.RIGHT_ELBOW],
    landmarks[POSE_LANDMARKS.RIGHT_WRIST]
  );
  const avgElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;

  const bodyStraight = avgBodyAngle > 160;
  const elbowBent = avgElbowAngle > 70 && avgElbowAngle < 120;

  const bodyScore = Math.min(100, Math.max(0, (avgBodyAngle - 140) * 2));
  const elbowScore = Math.min(100, 100 - Math.abs(avgElbowAngle - 90) * 1.5);
  const totalScore = Math.round(bodyScore * 0.5 + elbowScore * 0.5);

  if (bodyStraight && elbowBent) {
    return { isCorrect: true, score: totalScore, feedback: '✅ 俯卧撑姿势标准！' };
  }
  return {
    isCorrect: false,
    score: Math.max(30, totalScore),
    feedback: !bodyStraight ? '⚠️ 身体成一条直线，腰不要塌' : '⚠️ 手肘再弯曲一点，约90度',
  };
}

// 锻炼 - 深蹲: 膝盖弯曲约90度，腰背挺直
export function checkExerciseSquat(landmarks: PoseLandmark[]): ActionResult {
  const leftKneeAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.LEFT_HIP],
    landmarks[POSE_LANDMARKS.LEFT_KNEE],
    landmarks[POSE_LANDMARKS.LEFT_ANKLE]
  );
  const rightKneeAngle = calculateAngle(
    landmarks[POSE_LANDMARKS.RIGHT_HIP],
    landmarks[POSE_LANDMARKS.RIGHT_KNEE],
    landmarks[POSE_LANDMARKS.RIGHT_ANKLE]
  );

  const avgKneeAngle = (leftKneeAngle + rightKneeAngle) / 2;
  const torsoAngle = calculateTorsoAngle(landmarks);

  // 膝盖弯曲 70°-110° 为标准深蹲，躯干前倾 < 30°
  const kneeOk = avgKneeAngle > 70 && avgKneeAngle < 110;
  const torsoOk = torsoAngle < 30;

  const kneeScore = Math.min(100, 100 - Math.abs(avgKneeAngle - 90) * 1.2);
  const torsoScore = Math.min(100, 100 - torsoAngle * 2);
  const totalScore = Math.round(kneeScore * 0.6 + torsoScore * 0.4);

  if (kneeOk && torsoOk) {
    return { isCorrect: true, score: totalScore, feedback: '✅ 深蹲姿势标准！继续加油' };
  }
  if (!kneeOk) {
    return {
      isCorrect: false,
      score: Math.max(30, totalScore),
      feedback: avgKneeAngle > 110 ? '⚠️ 膝盖再弯曲一点，蹲深一些' : '⚠️ 不要蹲太深，膝盖约90度',
    };
  }
  return {
    isCorrect: false,
    score: Math.max(30, totalScore),
    feedback: '⚠️ 腰背挺直，不要弯腰',
  };
}

// 锻炼 - 平板支撑: 肩髋踝成一直线
export function checkExercisePlank(landmarks: PoseLandmark[]): ActionResult {
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
  const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

  // 身体直线度: 肩-髋-踝角度接近 180°
  const leftBodyAngle = calculateAngle(leftShoulder, leftHip, leftAnkle);
  const rightBodyAngle = calculateAngle(rightShoulder, rightHip, rightAnkle);
  const avgBodyAngle = (leftBodyAngle + rightBodyAngle) / 2;

  // 髋部高度：不塌腰不翘臀
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipY = (leftHip.y + rightHip.y) / 2;
  const ankleY = (leftAnkle.y + rightAnkle.y) / 2;
  const bodyLength = Math.abs(ankleY - shoulderY) || 1;
  const hipDrop = Math.abs(hipY - (shoulderY + ankleY) / 2) / bodyLength;

  const bodyStraight = avgBodyAngle > 150 && hipDrop < 0.15;
  const score = Math.round(Math.min(100, Math.max(0, (avgBodyAngle - 120) * 2 - hipDrop * 300)));

  if (bodyStraight) {
    return { isCorrect: true, score: Math.min(100, score + 10), feedback: '✅ 平板支撑标准！核心收紧' };
  }
  return {
    isCorrect: false,
    score: Math.max(30, score),
    feedback: hipDrop > 0.15 ? '⚠️ 腰不要塌，收紧核心' : '⚠️ 身体成一条直线',
  };
}

// 锻炼 - 开合跳: 手脚同时张开
export function checkExerciseJumpingJack(landmarks: PoseLandmark[]): ActionResult {
  const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
  const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];
  const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
  const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];

  const shoulderWidth = calculateDistance(leftShoulder, rightShoulder);
  const handDistance = calculateDistance(leftWrist, rightWrist);
  const footDistance = calculateDistance(leftAnkle, rightAnkle);

  // 开合跳"开"的状态：双手举过头顶，双脚分开 > 1.3 肩宽
  const handsUp = leftWrist.y < leftShoulder.y && rightWrist.y < rightShoulder.y;
  const feetApart = footDistance > shoulderWidth * 1.3;
  const handsWide = handDistance > shoulderWidth * 1.2;

  const openScore = (handsUp ? 40 : 0) + (feetApart ? 30 : 0) + (handsWide ? 30 : 0);

  if (handsUp && feetApart) {
    return { isCorrect: true, score: Math.min(100, openScore + 10), feedback: '✅ 开合跳标准！继续跳' };
  }
  if (!handsUp && !feetApart) {
    return { isCorrect: false, score: 40, feedback: '⚠️ 手脚同时打开，跳起来！' };
  }
  return {
    isCorrect: false,
    score: Math.max(30, openScore),
    feedback: !handsUp ? '⚠️ 双手举过头顶' : '⚠️ 双脚再分开一点',
  };
}

// 锻炼 - 仰卧起坐预备姿势: 上半身抬起约45度
export function checkExerciseSitupReady(landmarks: PoseLandmark[]): ActionResult {
  const torsoAngle = calculateTorsoAngle(landmarks);
  const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
  const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
  const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
  const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];

  // 肩髋距离缩短（上半身抬起）+ 躯干前倾 30°-60°
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipY = (leftHip.y + rightHip.y) / 2;
  const _torsoVerticalRatio = Math.abs(shoulderY - hipY); // 抬起后肩髋垂直距离变小

  const angleOk = torsoAngle > 25 && torsoAngle < 70;

  const score = Math.round(
    Math.min(100, Math.max(0, 100 - Math.abs(torsoAngle - 45) * 2.5))
  );

  if (angleOk) {
    return { isCorrect: true, score, feedback: '✅ 仰卧起坐预备姿势标准！' };
  }
  return {
    isCorrect: false,
    score: Math.max(30, score),
    feedback: torsoAngle < 25 ? '⚠️ 上半身再抬起来一点' : '⚠️ 不要起太高，约45度即可',
  };
}

// 动作判断映射表
export const ACTION_CHECKERS: Record<string, (landmarks: PoseLandmark[]) => ActionResult> = {
  // 篮球
  dribble: checkBasketballDribble,
  shoot: checkBasketballShoot,
  pass: checkBasketballPass,
  // 足球
  tap: checkFootballTap,
  'inside-pass': checkFootballInsidePass,
  stop: checkFootballStop,
  // 田径
  'high-knee': checkAthleticsHighKnee,
  lunge: checkAthleticsLunge,
  start: checkAthleticsStart,
  // 书法（单项）
  posture: checkCalligraphyPosture,
  grip: checkCalligraphyGrip,
  distance: checkCalligraphyDistance,
  // 书法（综合，用坐姿作为主返回，综合检测在页面层处理）
  'calligraphy-all': checkCalligraphyPosture,
  // 锻炼
  pushup: checkExercisePushup,
  squat: checkExerciseSquat,
  plank: checkExercisePlank,
  'jumping-jack': checkExerciseJumpingJack,
  'situp-ready': checkExerciseSitupReady,
};
