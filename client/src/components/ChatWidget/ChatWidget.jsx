import { useState, useRef, useEffect, useContext } from "react";
import { MessageCircle, X } from "lucide-react";
import styles from "./ChatWidget.module.css";
import ChatBot from "./ChatBot/ChatBot.jsx";
import { AppState } from "../../App";

function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const widgetRef = useRef(null);
  const { user } = useContext(AppState);

  useEffect(() => {
    function handleClickOutside(event) {
      if (widgetRef.current && !widgetRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  if (!user) {
    return null;
  }

  return (
    <div className={styles.triggerWrapper} ref={widgetRef}>
      {isOpen && (
        <div className={styles.windowContainer}>
          <ChatBot onClose={() => setIsOpen(false)} />
        </div>
      )}

      <button
        type="button"
        className={styles.floatingButton}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? "Close chat" : "Open chat"}
      >
        {isOpen ? <X size={28} /> : <MessageCircle size={28} />}
      </button>
    </div>
  );
}

export default ChatWidget;
