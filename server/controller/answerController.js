import { StatusCodes } from "http-status-codes";
import supabase from "../DB/dbconfig.js";
import { runAiChatCompletion } from "../utils/groqClient.js";
import xss from "xss";

const getAnswers = async (req, res) => {
  const { question_id } = req.params;

  const questionIdNum = parseInt(question_id, 10);
  if (isNaN(questionIdNum)) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Invalid question_idi",
    });
  }

  try {
    const { data: question, error: qError } = await supabase
      .from("questions")
      .select("questionid")
      .eq("questionid", questionIdNum)
      .maybeSingle();

    if (qError) throw qError;

    if (!question) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Question not found",
      });
    }

    const { data: answers, error: aError } = await supabase
      .from("answers")
      .select(
        `
        answerid,
        answer,
        created_at,
        userid,
        users!inner (
          username,
          profile_picture
        )
      `
      )
      .eq("questionid", questionIdNum);

    if (aError) throw aError;

    const formatted = (answers || []).map((a) => ({
      answer_id: a.answerid,
      content: a.answer,
      user_name: a.users?.username,
      created_at: a.created_at,
      userid: a.userid,
      profile_picture: a.users?.profile_picture,
    }));

    return res.status(StatusCodes.OK).json({ answers: formatted });
  } catch (error) {
    console.error("Error getting answers:", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Internal server error",
    });
  }
};

const getAnswerSummary = async (req, res) => {
  const { question_id } = req.params;

  try {
    const { data: question, error: qError } = await supabase
      .from("questions")
      .select("title, description")
      .eq("questionid", question_id)
      .maybeSingle();

    if (qError) throw qError;

    const { data: answers, error: aError } = await supabase
      .from("answers")
      .select("answer")
      .eq("questionid", question_id);

    if (aError) throw aError;

    if (!question) {
      return res
        .status(StatusCodes.NOT_FOUND)
        .json({ message: "Question not found" });
    }

    if (!answers || answers.length === 0) {
      return res
        .status(StatusCodes.OK)
        .json({ summary: "No answers yet to summarize." });
    }

    const allAnswersText = answers
      .map((a, i) => `Answer ${i + 1}: ${a.answer}`)
      .join("\n\n");

    const messages = [
      {
        role: "system",
        content: `You are a high-precision data summarizer. 
        TASK: Summarize technical solutions provided in the text.
        CONSTRAINTS:
        - DO NOT mention "the community," "users," or "the forum."
        - DO NOT use introductory phrases like "It seems like" or "The consensus is."
        - DO NOT explain what you are doing.
        - Start immediately with the core technical summary.
        - Maximum 3 concise sentences.`,
      },
      {
        role: "user",
        content: `Question Title: ${question.title}
        Description: ${question.description}
        
        Answers to summarize:
        ${allAnswersText}`,
      },
    ];

    const { completion } = await runAiChatCompletion({
      messages,
      temperature: 0.3,
    });

    const summaryText = completion.choices[0].message.content;

    return res.status(StatusCodes.OK).json({
      summary: summaryText,
      answerCount: answers.length,
    });
  } catch (error) {
    console.error("Summarization Error:", error);
    return res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Failed to summarize answers" });
  }
};

const postAnswer = async (req, res) => {
  const { question_id, answer } = req.body;

  if (!question_id || !answer) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "question_id and answer are required",
    });
  }

  const questionIdNum = parseInt(question_id, 10);
  if (isNaN(questionIdNum)) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Invalid question_id",
    });
  }

  try {
    const { data: question, error: qError } = await supabase
      .from("questions")
      .select("questionid")
      .eq("questionid", questionIdNum)
      .maybeSingle();

    if (qError) throw qError;

    if (!question) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Question not found",
      });
    }

    const userId = req.user.userid;

    const { error: insertError } = await supabase.from("answers").insert({
      questionid: questionIdNum,
      userid: userId,
      answer,
    });

    if (insertError) throw insertError;

    return res.status(StatusCodes.CREATED).json({
      message: "Answer posted successfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Internal server error",
    });
  }
};

const editAnswer = async (req, res) => {
  const { answer_id } = req.params;
  const { answer } = req.body;
  const userId = req.user?.userid;

  const answerIdNum = parseInt(answer_id, 10);
  if (isNaN(answerIdNum)) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Invalid answer_id",
    });
  }

  if (!answer) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Answer content is required",
    });
  }

  try {
    const { data: existingAnswer, error: findError } = await supabase
      .from("answers")
      .select("userid")
      .eq("answerid", answerIdNum)
      .maybeSingle();

    if (findError) throw findError;

    if (!existingAnswer) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Answer not found",
      });
    }

    if (Number(existingAnswer.userid) !== Number(userId)) {
      return res.status(StatusCodes.FORBIDDEN).json({
        message: "You can only edit your own answers",
      });
    }

    const sanitizedAnswer = xss(answer);

    const { error: updateError } = await supabase
      .from("answers")
      .update({ answer: sanitizedAnswer })
      .eq("answerid", answerIdNum)
      .eq("userid", userId);

    if (updateError) throw updateError;

    return res.status(StatusCodes.OK).json({
      message: "Answer updated successfully",
    });
  } catch (error) {
    console.error("Error editing answer:", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Internal server error",
    });
  }
};

const deleteAnswer = async (req, res) => {
  const { answer_id } = req.params;
  const userId = req.user?.userid;

  const answerIdNum = parseInt(answer_id, 10);
  if (isNaN(answerIdNum)) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Invalid answer_id",
    });
  }

  try {
    const { data: existingAnswer, error: findError } = await supabase
      .from("answers")
      .select("userid")
      .eq("answerid", answerIdNum)
      .maybeSingle();

    if (findError) throw findError;

    if (!existingAnswer) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Answer not found",
      });
    }

    if (Number(existingAnswer.userid) !== Number(userId)) {
      return res.status(StatusCodes.FORBIDDEN).json({
        message: "You can only delete your own answers",
      });
    }

    const { error: deleteError } = await supabase
      .from("answers")
      .delete()
      .eq("answerid", answerIdNum)
      .eq("userid", userId);

    if (deleteError) throw deleteError;

    return res.status(StatusCodes.OK).json({
      message: "Answer deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting answer:", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Internal server error",
    });
  }
};

const getSingleAnswer = async (req, res) => {
  const { answer_id } = req.params;

  const answerIdNum = parseInt(answer_id, 10);
  if (isNaN(answerIdNum)) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      message: "Invalid answer_id",
    });
  }

  try {
    const { data: answer, error } = await supabase
      .from("answers")
      .select(
        `
        answerid,
        answer,
        questionid,
        userid,
        created_at,
        users!inner (
          username
        )
      `
      )
      .eq("answerid", answerIdNum)
      .maybeSingle();

    if (error) throw error;

    if (!answer) {
      return res.status(StatusCodes.NOT_FOUND).json({
        message: "Answer not found",
      });
    }

    return res.status(StatusCodes.OK).json({
      answer: {
        answerid: answer.answerid,
        answer: answer.answer,
        questionid: answer.questionid,
        userid: answer.userid,
        created_at: answer.created_at,
        username: answer.users?.username,
      },
    });
  } catch (error) {
    console.error("Error fetching single answer:", error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      message: "Internal server error",
    });
  }
};

export {
  getAnswers,
  postAnswer,
  getAnswerSummary,
  editAnswer,
  deleteAnswer,
  getSingleAnswer,
};
