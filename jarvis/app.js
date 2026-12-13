const extraStyle = document.createElement("style");
extraStyle.textContent = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { 
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: linear-gradient(135deg, #1a1c20 0%, #0f1012 100%);
  color: #e8e9eb;
  min-height: 100vh;
  padding: 16px;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid #2a2d34;
}

.header-left h1 {
  font-size: 28px;
  font-weight: 700;
  color: #00d09c;
  letter-spacing: -0.5px;
}

.header-left p {
  font-size: 13px;
  color: #888c94;
  margin-top: 2px;
}

.header-right {
  display: flex;
  gap: 10px;
  align-items: center;
}

.icon-btn {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: none;
  background: #252830;
  color: #00d09c;
  font-size: 20px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.icon-btn:hover, .icon-btn:active {
  background: #00d09c;
  color: #0f1012;
  transform: scale(1.05);
}

#messages {
  height: calc(100vh - 260px);
  overflow-y: auto;
  margin-bottom: 20px;
  padding-right: 8px;
}

#messages::-webkit-scrollbar { width: 4px; }
#messages::-webkit-scrollbar-thumb { background: #3a3d44; border-radius: 2px; }

.message {
  max-width: 80%;
  padding: 14px 18px;
  margin-bottom: 16px;
  line-height: 1.5;
  animation: messageIn 0.3s ease;
}

@keyframes messageIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.message.user {
  background: linear-gradient(135deg, #00b888 0%, #00d09c 100%);
  color: #001a12;
  margin-left: auto;
  border-radius: 18px 18px 6px 18px;
  box-shadow: 0 2px 8px rgba(0, 208, 156, 0.15);
}

.message.bot {
  background: #252830;
  color: #e8e9eb;
  margin-right: auto;
  border-radius: 18px 18px 18px 6px;
  border: 1px solid #30343c;
}

.message.typing {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 10px 18px;
}

.dots { display: inline-flex; gap: 5px; }
.dots i { 
  width: 8px; height: 8px; border-radius: 50%; 
  background: #00d09c; opacity: 0.3;
  animation: jarvis-dot 1.4s infinite ease-in-out;
}
.dots i:nth-child(2) { animation-delay: 0.2s; }
.dots i:nth-child(3) { animation-delay: 0.4s; }
@keyframes jarvis-dot { 
  0%, 80%, 100% { opacity: 0.25; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-5px); }
}

.input-area {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 16px 20px 24px;
  background: linear-gradient(to top, #0f1012 85%, transparent);
}

.input-wrapper {
  display: flex;
  gap: 10px;
  align-items: center;
  max-width: 600px;
  margin: 0 auto;
}

#chatInput {
  flex: 1;
  padding: 14px 20px;
  border-radius: 14px;
  border: 1px solid #30343c;
  background: #252830;
  color: #fff;
  font-size: 16px;
  outline: none;
  transition: border-color 0.2s;
}

#chatInput:focus { border-color: #00d09c; }

.btn {
  padding: 14px 22px;
  border-radius: 14px;
  border: none;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-mic {
  background: #252830;
  color: #00d09c;
  width: 48px;
  height: 48px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.btn-mic.recording {
  background: #e53935;
  color: white;
  animation: pulse 1s infinite;
}

@keyframes pulse {
  0% { box-shadow: 0 0 0 0 rgba(229, 57, 53, 0.4); }
  70% { box-shadow: 0 0 0 10px rgba(229, 57, 53, 0); }
  100% { box-shadow: 0 0 0 0 rgba(229, 57, 53, 0); }
}

.btn-primary {
  background: linear-gradient(135deg, #00b888 0%, #00d09c 100%);
  color: #001a12;
}

.btn-primary:active { transform: scale(0.97); }

.toast {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px);
  background: #252830;
  color: white;
  padding: 12px 24px;
  border-radius: 10px;
  border: 1px solid #00d09c;
  opacity: 0;
  transition: all 0.3s ease;
  z-index: 1000;
  font-size: 14px;
}

.toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
`;
document.head.append(extraStyle);
