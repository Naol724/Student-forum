import supabase from "../DB/dbconfig.js";
import { StatusCodes } from "http-status-codes";
import xss from "xss";

function flattenQuestion(row) {
  const user = row.users || {};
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

async function getAllQuestions(req, res) {
  try {
    const { data: questions, error } = await supabase
      .from("questions")
      .select(
        `
        questionid,
        title,
        description,
        tag,
        userid,
        created_at,
        users!inner (
          username,
          firstname,
          lastname,
          profile_picture
        )
      `
      )
      .order("questionid", { ascending: false });

    if (error) throw error;

    if (!questions || questions.length === 0) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "No questions found.",
      });
    }

    return res.status(StatusCodes.OK).json({
      message: "Questions retrieved successfully",
      questions: questions.map(flattenQuestion),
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
    const { data: question, error } = await supabase
      .from("questions")
      .select(
        `
        questionid,
        title,
        description,
        tag,
        userid,
        created_at,
        users!inner (
          username,
          firstname,
          lastname
        )
      `
      )
      .eq("questionid", questionid)
      .maybeSingle();

    if (error) throw error;

    if (!question) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Question not found.",
      });
    }

    return res.status(StatusCodes.OK).json({
      message: "Question retrieved successfully",
      question: flattenQuestion(question),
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

    const sanitizedTitle = xss(title);
    const sanitizedDescription = xss(description);
    const sanitizedTag = tag ? xss(tag) : null;

    const { data, error } = await supabase
      .from("questions")
      .insert({
        title: sanitizedTitle,
        description: sanitizedDescription,
        tag: sanitizedTag,
        userid: userId,
      })
      .select("questionid")
      .single();

    if (error) throw error;

    res.status(StatusCodes.CREATED).json({
      message: "Question Posted Successfully!",
      questionId: data.questionid,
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

    const { data: question, error: findError } = await supabase
      .from("questions")
      .select("userid")
      .eq("questionid", questionid)
      .maybeSingle();

    if (findError) throw findError;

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

    const { error: updateError } = await supabase
      .from("questions")
      .update(updates)
      .eq("questionid", questionid)
      .eq("userid", userId);

    if (updateError) throw updateError;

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

    const { data: question, error: findError } = await supabase
      .from("questions")
      .select("userid")
      .eq("questionid", questionid)
      .maybeSingle();

    if (findError) throw findError;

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

    const { error: deleteError } = await supabase
      .from("questions")
      .delete()
      .eq("questionid", questionid)
      .eq("userid", userId);

    if (deleteError) throw deleteError;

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
