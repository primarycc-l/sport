// 姿态关键点索引 (MediaPipe Pose 33 个关键点)
// 参考: https://developers.google.com/mediapipe/solutions/vision/pose_landmarker
export const POSE_LANDMARKS = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

// 骨骼连接线 (起点, 终点, 颜色)
export const POSE_CONNECTIONS: Array<[number, number, string]> = [
  // 脸部
  [0, 11, '#FF6B6B'],
  [0, 12, '#FF6B6B'],
  // 躯干
  [11, 12, '#4ECDC4'],
  [11, 23, '#4ECDC4'],
  [12, 24, '#4ECDC4'],
  [23, 24, '#4ECDC4'],
  // 左臂
  [11, 13, '#FFE66D'],
  [13, 15, '#FFE66D'],
  [15, 17, '#FFE66D'],
  [15, 19, '#FFE66D'],
  [15, 21, '#FFE66D'],
  [17, 19, '#FFE66D'],
  // 右臂
  [12, 14, '#FFB347'],
  [14, 16, '#FFB347'],
  [16, 18, '#FFB347'],
  [16, 20, '#FFB347'],
  [16, 22, '#FFB347'],
  [18, 20, '#FFB347'],
  // 左腿
  [23, 25, '#95E1D3'],
  [25, 27, '#95E1D3'],
  [27, 29, '#95E1D3'],
  [27, 31, '#95E1D3'],
  [29, 31, '#95E1D3'],
  // 右腿
  [24, 26, '#87CEEB'],
  [26, 28, '#87CEEB'],
  [28, 30, '#87CEEB'],
  [28, 32, '#87CEEB'],
  [30, 32, '#87CEEB'],
];

// 关键点颜色
export const LANDMARK_COLOR = '#FF8C42';
