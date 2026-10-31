import { StatusCodes } from "http-status-codes";
import xss from "xss";
import { Question, User, Answer } from "../DB/models.js";

function flattenQuestion(row, user = {}) {
  return {
    questionid: row.questionid,
    title: row.title,
    description: row.description,
    tag: row.tag,
    userid: row.userid,
    created_at: row.created_at,
    username: user.username,
    firstname: user.firstname,
    lastname: user.lastname,
    profile_picture: user.profile_picture,
  };
}

async function usersByIds(userids) {
  const users = await User.find({ userid: { $in: userids } }).select(
    "userid username firstname lastname profile_picture"
  );
  const map = new Map();
  for (const u of users) map.set(u.userid, u);
  return map;
}

async function getAllQuestions(req, res) {
  try {
    const questions = await Question.find()
      .sort({ questionid: -1 })
      .lean();

    if (!questions.length) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "No questions found.",
      });
    }

    const userMap = await usersByIds(questions.map((q) => q.userid));

    return res.status(StatusCodes.OK).json({
      message: "Questions retrieved successfully",
      questions: questions.map((q) =>
        flattenQuestion(q, userMap.get(q.userid) || {})
      ),
    });
  } catch (error) {
    console.error("Database error:", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "An unexpected error occurred",
      error: error.message,
    });
  }
}

async function getSingleQuestion(req, res) {
  const { questionid } = req.params;
  try {
    const question = await Question.findOne({
      questionid: Number(questionid),
    }).lean();

    if (!question) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Question not found.",
      });
    }

    const user = await User.findOne({ userid: question.userid })
      .select("username firstname lastname profile_picture")
      .lean();

    return res.status(StatusCodes.OK).json({
      message: "Question retrieved successfully",
      question: flattenQuestion(question, user || {}),
    });
  } catch (error) {
    console.log(error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "an error occured, try again",
      error: error.message,
    });
  }
}

const postQuestion = async (req, res) => {
  try {
    const { title, description, tag } = req.body;
    const userId = req.user?.userid;

    if (!title || !description || !userId) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Title, Description and userId required",
      });
    }
    if (tag && tag.length > 20) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Tag must be less than 20 characters",
      });
    }

    const created = await Question.create({
      title: xss(title),
      description: xss(description),
      tag: tag ? xss(tag) : null,
      userid: Number(userId),
    });

    res.status(StatusCodes.CREATED).json({
      message: "Question Posted Successfully!",
      questionId: created.questionid,
    });
  } catch (error) {
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Error posting question",
      error: error.message,
    });
  }
};

const editQuestion = async (req, res) => {
  try {
    const { questionid } = req.params;
    const { title, description, tag } = req.body;
    const userId = req.user?.userid;

    if (isNaN(questionid)) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({
      questionid: Number(questionid),
    }).select("userid");

    if (!question) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Question not found.",
      });
    }

    if (Number(question.userid) !== Number(userId)) {
      return res.status(StatusCodes.FORBIDDEN).json({
        message: "You can only edit your own questions.",
      });
    }

    const updates = {};
    if (title) updates.title = xss(title);
    if (description) updates.description = xss(description);
    if (tag) {
      if (tag.length > 20) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          message: "Tag must be less than 20 characters",
        });
      }
      updates.tag = xss(tag);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Nothing to update",
      });
    }

    await Question.updateOne(
      { questionid: Number(questionid), userid: Number(userId) },
      updates
    );

    return res.status(StatusCodes.OK).json({
      message: "Question updated successfully.",
    });
  } catch (error) {
    console.error(error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Error updating question",
    });
  }
};

const deleteQuestion = async (req, res) => {
  try {
    const { questionid } = req.params;
    const userId = req.user?.userid;

    if (isNaN(questionid)) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({
      questionid: Number(questionid),
    }).select("userid");

    if (!question) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Question not found.",
      });
    }

    if (Number(question.userid) !== Number(userId)) {
      return res.status(StatusCodes.FORBIDDEN).json({
        message: "You can only delete your own questions.",
      });
    }

    await Answer.deleteMany({ questionid: Number(questionid) });
    await Question.deleteOne({
      questionid: Number(questionid),
      userid: Number(userId),
    });

    return res.status(StatusCodes.OK).json({
      message: "Question deleted successfully.",
    });
  } catch (error) {
    console.error(error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Error deleting question",
    });
  }
};

export {
  getAllQuestions,
  getSingleQuestion,
  postQuestion,
  editQuestion,
  deleteQuestion,
};
