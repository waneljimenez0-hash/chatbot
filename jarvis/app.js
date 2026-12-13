
/* ROBOT ANIMADO JARVIS */

.robot-face {
  width: 110px;
  height: 110px;
  margin: auto;
  border-radius: 50%;
  background: radial-gradient(circle, #183f72, #090f25);
  border: 2px solid #39caff;
  box-shadow: 0 0 25px #168cff88;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 15px;
  transition: .3s;
}

.robot-eyes {
  display: flex;
  gap: 24px;
}

.robot-eyes span {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: #5de4ff;
  box-shadow: 0 0 15px #35c8ff;
  animation: eyeGlow 2s infinite alternate;
}

.robot-mouth {
  width: 30px;
  height: 5px;
  border-radius: 10px;
  background: #55dfff;
  box-shadow: 0 0 12px #35c8ff;
  transition: .1s;
}

.robot-face.speaking {
  box-shadow: 0 0 40px #a45cff;
  border-color: #bb80ff;
}

.robot-face.speaking .robot-mouth {
  animation: robotTalk .18s infinite alternate;
}

.robot-face.listening {
  border-color: #35ffb0;
  box-shadow: 0 0 35px #35ffb0;
}

.robot-face.thinking {
  animation: thinkingGlow 1s infinite alternate;
}

@keyframes robotTalk {
  from { height: 4px; width: 18px; }
  to { height: 22px; width: 28px; }
}

@keyframes eyeGlow {
  from { opacity: .55; }
  to { opacity: 1; }
}

@keyframes thinkingGlow {
  from { box-shadow: 0 0 10px #258cff; }
  to { box-shadow: 0 0 35px #a45cff; }
}
