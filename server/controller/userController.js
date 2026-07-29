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
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.join(__dirname, "..", "uploads", "profile-pictures");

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
  checkUser,
  register,
  forgotPassword,
  resetPassword,
  uploadProfilePicture,
  getProfilePicture,
  removeProfilePicture,
  upload,
};
