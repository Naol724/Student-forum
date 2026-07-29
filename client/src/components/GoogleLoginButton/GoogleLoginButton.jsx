import { GoogleLogin } from "@react-oauth/google";
import axios from "../../Api/axiosConfig";
import { useNavigate } from "react-router-dom";
import styles from "./GoogleLoginButton.module.css";

function GoogleLoginButton({ onError }) {
  const navigate = useNavigate();

  const handleSuccess = async (response) => {
    try {
      const { data } = await axios.post("/user/google", {
        credential: response.credential,
      });
      localStorage.setItem("token", data.token);
      navigate("/");
      window.location.reload();
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.msg ||
        error.message ||
        "Google login failed";
      if (onError) onError(message);
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.divider}>
        <span>or</span>
      </div>
      <div className={styles.buttonRow}>
        <GoogleLogin
          onSuccess={handleSuccess}
          onError={() => onError?.("Google Sign-In was cancelled or failed")}
          useOneTap={false}
          theme="outline"
          size="large"
          width="100%"
          text="continue_with"
          shape="rectangular"
        />
      </div>
    </div>
  );
}

export default GoogleLoginButton;
