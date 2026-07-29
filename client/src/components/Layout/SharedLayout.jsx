import { Outlet } from "react-router-dom";
import Header from "../../components/Header/Header";
import Footer from "../../components/Footer/Footer";
import ChatWidget from "../ChatWidget/ChatWidget";
import styles from "./SharedLayout.module.css";

function SharedLayout() {
  return (
    <div className={styles.layout}>
      <Header />
      <ChatWidget />
      <main className={styles.main}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default SharedLayout;
