import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);

export async function nextId(name) {
  const doc = await Counter.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
}

const userSchema = new mongoose.Schema(
  {
    userid: { type: Number, unique: true, index: true },
    username: { type: String, required: true, maxlength: 20 },
    firstname: { type: String, required: true, maxlength: 20 },
    lastname: { type: String, required: true, maxlength: 20 },
    email: { type: String, required: true, unique: true, maxlength: 255 },
    password: { type: String, default: null },
    google_id: { type: String },
    profile_picture: { type: String, default: null },
    reset_token: { type: String, default: null },
    reset_token_expires: { type: Date, default: null },
  },
  { timestamps: false }
);

userSchema.index(
  { google_id: 1 },
  { unique: true, partialFilterExpression: { google_id: { $type: "string" } } }
);

userSchema.pre("save", async function assignUserId(next) {
  if (this.isNew && !this.userid) {
    this.userid = await nextId("userid");
  }
  next();
});

const questionSchema = new mongoose.Schema(
  {
    questionid: { type: Number, unique: true, index: true },
    userid: { type: Number, required: true, index: true },
    title: { type: String, required: true, maxlength: 50 },
    description: { type: String, required: true, maxlength: 200 },
    tag: { type: String, default: null, maxlength: 20 },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

questionSchema.pre("save", async function assignQuestionId(next) {
  if (this.isNew && !this.questionid) {
    this.questionid = await nextId("questionid");
  }
  next();
});

const answerSchema = new mongoose.Schema(
  {
    answerid: { type: Number, unique: true, index: true },
    userid: { type: Number, required: true, index: true },
    questionid: { type: Number, required: true, index: true },
    answer: { type: String, required: true },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

answerSchema.pre("save", async function assignAnswerId(next) {
  if (this.isNew && !this.answerid) {
    this.answerid = await nextId("answerid");
  }
  next();
});

const chatSchema = new mongoose.Schema(
  {
    chatid: { type: Number, unique: true, index: true },
    userid: { type: Number, required: true, index: true },
    role: {
      type: String,
      required: true,
      enum: ["system", "user", "assistant"],
    },
    content: { type: String, required: true },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

chatSchema.pre("save", async function assignChatId(next) {
  if (this.isNew && !this.chatid) {
    this.chatid = await nextId("chatid");
  }
  next();
});

export const User = mongoose.models.User || mongoose.model("User", userSchema);
export const Question =
  mongoose.models.Question || mongoose.model("Question", questionSchema);
export const Answer =
  mongoose.models.Answer || mongoose.model("Answer", answerSchema);
export const ChatHistory =
  mongoose.models.ChatHistory || mongoose.model("ChatHistory", chatSchema);
