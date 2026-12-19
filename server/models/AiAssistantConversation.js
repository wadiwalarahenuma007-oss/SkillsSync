const mongoose = require("mongoose");

const assistantMessageSchema = new mongoose.Schema(
  {
    sender: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    text: {
      type: String,
      required: true,
      maxlength: 12000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const aiAssistantConversationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["student", "mentor", "company"],
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    messages: {
      type: [assistantMessageSchema],
      default: [],
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

aiAssistantConversationSchema.index({ user: 1, role: 1, isActive: 1, updatedAt: -1 });

module.exports =
  mongoose.models.AiAssistantConversation ||
  mongoose.model("AiAssistantConversation", aiAssistantConversationSchema);
