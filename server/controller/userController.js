import { StatusCodes } from "http-status-codes";
import supabase from "../DB/dbconfig.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { fileURLToPath } from "url";
import { OAuth2Client } from "google-auth-library";
import { getGoogleClientId, getGoogleClientSecret } from "../config/env.js";
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.join(__dirname, "..", "uploads", "profile-pictures");

const googleClientId = getGoogleClientId();
const googleClientSecret = getGoogleClientSecret();
// redirect_uri "postmessage" is required for @react-oauth/google auth-code popup flow
const googleClient = new OAuth2Client(
  googleClientId,
  googleClientSecret || undefined,
  "postmessage"
);

function makeUsernameFromEmail(email = "") {
  const base = String(email)
    .split("@")[0]
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 16);
  return base || `user${Date.now().toString().slice(-6)}`;
}

async function ensureUniqueUsername(baseUsername) {
  let candidate = baseUsername.slice(0, 20);
  let attempt = 0;

  while (attempt < 20) {
    const { data, error } = await supabase
      .from("users")
      .select("userid")
      .eq("username", candidate)
      .maybeSingle();
    if (error) throw error;
    if (!data) return candidate;
    attempt += 1;
    const suffix = String(attempt);
    candidate = `${baseUsername.slice(0, Math.max(1, 20 - suffix.length))}${suffix}`;
  }

  return `u${Date.now().toString().slice(-19)}`;
}

function issueToken(user) {
  return jwt.sign(
    { username: user.username, userid: user.userid },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

const RLS_FIX_MESSAGE =
  'Supabase Row Level Security is blocking writes. Open SQL Editor and run: ALTER TABLE users DISABLE ROW LEVEL SECURITY; ALTER TABLE questions DISABLE ROW LEVEL SECURITY; ALTER TABLE answers DISABLE ROW LEVEL SECURITY; ALTER TABLE chat_history DISABLE ROW LEVEL SECURITY;  (same as server/DB/fix_rls.sql). Or add SUPABASE_SERVICE_ROLE_KEY to server/.env from Settings → API.';

function isRlsError(error) {
  return /row-level security|RLS/i.test(
    String(error?.message || "") + String(error?.code || "")
  );
}

async function register(req, res) {
  const { username, firstname, lastname, email, password } = req.body;
  if (!username || !firstname || !lastname || !email || !password) {
    return res
      .status(StatusCodes.BAD_REQUEST)
      .json({ message: "All fields are required" });
  }
  try {
    const { data: userExists, error: findError } = await supabase
      .from("users")
      .select("userid")
      .eq("email", email)
      .maybeSingle();

    if (findError) throw findError;

    if (userExists) {
      return res
        .status(StatusCodes.CONFLICT)
        .json({ message: "User with this email already exists" });
    }
    if (password.length < 8) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Password must be at least 8 characters long" });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const { error: insertError } = await supabase.from("users").insert({
      username,
      firstname,
      lastname,
      email,
      password: hashedPassword,
    });
    if (insertError) throw insertError;

    return res.status(201).json({ message: "User registered successfully" });
  } catch (err) {
    console.error("Error during registration:", err);
    if (isRlsError(err)) {
      return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
        message: RLS_FIX_MESSAGE,
      });
    }
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: err.message || "Internal server error",
    });
  }
}

const login = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res
      .status(StatusCodes.BAD_REQUEST)
      .json({ msg: "Please provide all required information." });
  }
  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("username, email, userid, password, firstname, lastname")
      .eq("email", email)
      .maybeSingle();

    if (error) throw error;

    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ msg: "Invalid Credentials" });
    }

    if (!user.password) {
      return res.status(StatusCodes.UNAUTHORIZED).json({
        msg: "This account uses Google Sign-In. Please continue with Google.",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.password);

    if (!isPasswordCorrect) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ msg: "Invalid Credentials" });
    }

    const username = user.username;
    const userid = user.userid;
    const token = jwt.sign({ username, userid }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    return res.status(StatusCodes.OK).json({
      msg: "User login successful",
      token,
    });
  } catch (error) {
    console.log("Login error:", error.message);
    return res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ msg: "Error fetching user data" });
  }
};

const checkUser = async (req, res) => {
  const username = req.user.username;
  const userid = req.user.userid;

  return res
    .status(StatusCodes.OK)
    .json({ message: "valid user", username, userid });
};

const googleLogin = async (req, res) => {
  const { credential, access_token, code } = req.body;

  if (!credential && !access_token && !code) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Google credential, access_token, or code is required",
    });
  }

  if (!googleClientId) {
    return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
      message:
        "Google login is not configured on the API server. On Render → Environment, add GOOGLE_CLIENT_ID, Save, and redeploy.",
    });
  }

  try {
    let googleId;
    let email;
    let firstname;
    let lastname;
    let picture = null;
    let emailVerified = true;

    if (code) {
      if (!googleClientSecret) {
        return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
          message:
            "GOOGLE_CLIENT_SECRET is missing on the API server. Add it to server/.env (and Render), then restart.",
        });
      }
      const { tokens } = await googleClient.getToken(code);
      if (!tokens.id_token) {
        return res
          .status(StatusCodes.UNAUTHORIZED)
          .json({ message: "Google did not return an ID token" });
      }
      const ticket = await googleClient.verifyIdToken({
        idToken: tokens.id_token,
        audience: googleClientId,
      });
      const payload = ticket.getPayload();
      googleId = payload?.sub;
      email = payload?.email?.toLowerCase();
      firstname = (payload?.given_name || "Google").slice(0, 20);
      lastname = (payload?.family_name || "User").slice(0, 20);
      picture = payload?.picture || null;
      emailVerified = payload?.email_verified !== false;
    } else if (credential) {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: googleClientId,
      });
      const payload = ticket.getPayload();
      googleId = payload?.sub;
      email = payload?.email?.toLowerCase();
      firstname = (payload?.given_name || "Google").slice(0, 20);
      lastname = (payload?.family_name || "User").slice(0, 20);
      picture = payload?.picture || null;
      emailVerified = payload?.email_verified !== false;
    } else {
      const userInfoRes = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        { headers: { Authorization: `Bearer ${access_token}` } }
      );
      if (!userInfoRes.ok) {
        return res
          .status(StatusCodes.UNAUTHORIZED)
          .json({ message: "Invalid Google access token" });
      }
      const profile = await userInfoRes.json();
      googleId = profile.sub;
      email = profile.email?.toLowerCase();
      firstname = (profile.given_name || "Google").slice(0, 20);
      lastname = (profile.family_name || "User").slice(0, 20);
      picture = profile.picture || null;
      emailVerified = profile.email_verified !== false;
    }

    if (!email || !googleId) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "Invalid Google token" });
    }

    if (!emailVerified) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ message: "Google email is not verified" });
    }

    const schemaHint =
      "Run this SQL once in Supabase → SQL Editor: ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255); ALTER TABLE users ALTER COLUMN password DROP NOT NULL; ALTER TABLE users ALTER COLUMN email TYPE VARCHAR(255);";

    let { data: user, error: byGoogleError } = await supabase
      .from("users")
      .select("userid, username, email, google_id, profile_picture")
      .eq("google_id", googleId)
      .maybeSingle();

    if (byGoogleError) {
      if (/google_id|schema cache|PGRST204/i.test(byGoogleError.message || "")) {
        return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
          message: `Database is missing Google login columns. ${schemaHint}`,
        });
      }
      throw byGoogleError;
    }

    if (!user) {
      const { data: byEmail, error: byEmailError } = await supabase
        .from("users")
        .select("userid, username, email, google_id, profile_picture")
        .eq("email", email)
        .maybeSingle();

      if (byEmailError) {
        if (/google_id|schema cache|PGRST204/i.test(byEmailError.message || "")) {
          return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
            message: `Database is missing Google login columns. ${schemaHint}`,
          });
        }
        throw byEmailError;
      }

      if (byEmail) {
        const updates = { google_id: googleId };
        if (!byEmail.profile_picture && picture) {
          updates.profile_picture = picture;
        }

        const { data: linked, error: linkError } = await supabase
          .from("users")
          .update(updates)
          .eq("userid", byEmail.userid)
          .select("userid, username, email, google_id, profile_picture")
          .single();

        if (linkError) {
          if (/google_id|schema cache|PGRST204/i.test(linkError.message || "")) {
            return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
              message: `Database is missing Google login columns. ${schemaHint}`,
            });
          }
          throw linkError;
        }
        user = linked;
      } else {
        const username = await ensureUniqueUsername(
          makeUsernameFromEmail(email)
        );
        const { data: created, error: createError } = await supabase
          .from("users")
          .insert({
            username,
            firstname,
            lastname,
            email,
            password: null,
            google_id: googleId,
            profile_picture: picture,
          })
          .select("userid, username, email, google_id, profile_picture")
          .single();

        if (createError) {
          if (
            /google_id|null value in column \"password\"|schema cache|PGRST204/i.test(
              createError.message || ""
            )
          ) {
            return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
              message: `Database is missing Google login columns. ${schemaHint}`,
            });
          }
          throw createError;
        }
        user = created;
      }
    }

    const token = issueToken(user);

    return res.status(StatusCodes.OK).json({
      msg: "Google login successful",
      token,
      user: {
        userid: user.userid,
        username: user.username,
        email: user.email,
        profile_picture: user.profile_picture,
      },
    });
  } catch (error) {
    console.error("Google login error:", error);
    if (isRlsError(error)) {
      return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
        message: RLS_FIX_MESSAGE,
      });
    }
    if (/google_id/i.test(error.message || "")) {
      return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({
        message:
          "Database is missing google_id. Run server/DB/google_auth.sql in Supabase SQL Editor, then try again.",
      });
    }
    if (/invalid_grant|redirect_uri/i.test(error.message || "")) {
      return res.status(StatusCodes.UNAUTHORIZED).json({
        message:
          "Google OAuth rejected the login code. In Google Cloud Console → Credentials → your Web client, add Authorized JavaScript origins: http://localhost:5173",
      });
    }
    return res.status(StatusCodes.UNAUTHORIZED).json({
      message: error.message || "Google authentication failed",
    });
  }
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(uploadsRoot)) {
      fs.mkdirSync(uploadsRoot, { recursive: true });
    }
    cb(null, uploadsRoot);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      `profile-${req.user.userid}-${uniqueSuffix}${path.extname(
        file.originalname
      )}`
    );
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const allowedExt = /\.(jpe?g|png|gif)$/i;
    const allowedMime = /^image\/(jpeg|jpg|png|gif)$/i;
    const extOk = allowedExt.test(path.extname(file.originalname));
    const mimeOk = allowedMime.test(file.mimetype);

    if (extOk && mimeOk) {
      return cb(null, true);
    }
    cb(new Error("Only JPEG, PNG, or GIF images are allowed"));
  },
});

const uploadProfilePicture = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "No file uploaded",
      });
    }

    const userid = req.user.userid;
    const profilePictureUrl = `/uploads/profile-pictures/${req.file.filename}`;

    const { data: currentUser, error: findError } = await supabase
      .from("users")
      .select("profile_picture")
      .eq("userid", userid)
      .maybeSingle();

    if (findError) throw findError;

    const { error: updateError } = await supabase
      .from("users")
      .update({ profile_picture: profilePictureUrl })
      .eq("userid", userid);

    if (updateError) throw updateError;

    if (currentUser?.profile_picture) {
      const oldFilePath = path.join(
        uploadsRoot,
        path.basename(currentUser.profile_picture)
      );
      if (fs.existsSync(oldFilePath)) {
        fs.unlinkSync(oldFilePath);
      }
    }

    res.status(StatusCodes.OK).json({
      message: "Profile picture uploaded successfully",
      profilePictureUrl: profilePictureUrl,
    });
  } catch (error) {
    console.error("Error uploading profile picture:", error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: error.message || "Error uploading profile picture",
    });
  }
};

const getProfilePicture = async (req, res) => {
  try {
    const userid = req.user.userid;

    const { data: user, error } = await supabase
      .from("users")
      .select("profile_picture")
      .eq("userid", userid)
      .maybeSingle();

    if (error) throw error;

    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "User not found",
      });
    }

    res.status(StatusCodes.OK).json({
      profilePicture: user.profile_picture || null,
    });
  } catch (error) {
    console.error("Error fetching profile picture:", error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Error fetching profile picture",
    });
  }
};

const removeProfilePicture = async (req, res) => {
  try {
    const userid = req.user.userid;

    const { data: currentUser, error: findError } = await supabase
      .from("users")
      .select("profile_picture")
      .eq("userid", userid)
      .maybeSingle();

    if (findError) throw findError;

    const { error: updateError } = await supabase
      .from("users")
      .update({ profile_picture: null })
      .eq("userid", userid);

    if (updateError) throw updateError;

    if (currentUser?.profile_picture) {
      const filePath = path.join(
        uploadsRoot,
        path.basename(currentUser.profile_picture)
      );
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.status(StatusCodes.OK).json({
      message: "Profile picture removed successfully",
    });
  } catch (error) {
    console.error("Error removing profile picture:", error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Error removing profile picture",
      error: error.message,
    });
  }
};

const forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const { data: user, error: findError } = await supabase
      .from("users")
      .select("userid")
      .eq("email", email)
      .maybeSingle();

    if (findError) throw findError;

    if (!user) {
      return res.status(StatusCodes.OK).json({
        message:
          "If an account exists with this email, a reset link has been sent!",
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { error: updateError } = await supabase
      .from("users")
      .update({
        reset_token: hashedToken,
        reset_token_expires: expires,
      })
      .eq("email", email);

    if (updateError) throw updateError;

    const transporter = nodemailer.createTransport({
      host: "mail.birhann.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });

    const frontendUrl = (
      process.env.CLIENT_URL || "http://localhost:5173"
    ).replace(/\/$/, "");
    const resetLink = `${frontendUrl}/reset-password/${resetToken}`;

    await transporter.sendMail({
      from: '"Evangadi Forum" <noreply@yourapp.com>',
      to: email,
      subject: "Password Reset Request",
      html: `
        <h3>Password Reset Request</h3>
        <p>Click the link below to reset your password:</p>
        <a href="${resetLink}">${resetLink}</a>
        <p>This link will expire in 15 minutes.</p>
      `,
    });

    res.status(StatusCodes.OK).json({ message: "Password reset link sent" });
  } catch (error) {
    console.error(error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Something went wrong" });
  }
};

const resetPassword = async (req, res) => {
  const { token } = req.params;
  const { newPassword } = req.body;
  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

  try {
    const { data: user, error: findError } = await supabase
      .from("users")
      .select("userid, reset_token_expires")
      .eq("reset_token", hashedToken)
      .maybeSingle();

    if (findError) throw findError;

    const expired =
      !user ||
      !user.reset_token_expires ||
      new Date(user.reset_token_expires) <= new Date();

    if (expired) {
      return res
        .status(StatusCodes.BAD_REQUEST)
        .json({ message: "Invalid or expired token" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    const { error: updateError } = await supabase
      .from("users")
      .update({
        password: hashedPassword,
        reset_token: null,
        reset_token_expires: null,
      })
      .eq("userid", user.userid);

    if (updateError) throw updateError;

    res.json({ message: "Password reset successful" });
  } catch (error) {
    console.error(error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Something went wrong" });
  }
};

export {
  login,
  googleLogin,
  checkUser,
  register,
  forgotPassword,
  resetPassword,
  uploadProfilePicture,
  getProfilePicture,
  removeProfilePicture,
  upload,
};
