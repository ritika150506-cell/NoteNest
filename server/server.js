
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const app = express();
const server = http.createServer(app);

// Render provides its own PORT.
const PORT = process.env.PORT || 5000;

// Allow local development and the deployed frontend.
const allowedOrigins = [
  "http://localhost:5173",
  process.env.CLIENT_URL
].filter(Boolean);

const corsOptions = {
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "DELETE"]
};

const io = new Server(server, {
  cors: corsOptions
});

app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

const DATA_DIRECTORY = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIRECTORY, "notes.json");

// Create the data folder and file automatically.
if (!fs.existsSync(DATA_DIRECTORY)) {
  fs.mkdirSync(DATA_DIRECTORY, { recursive: true });
}

if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, "[]", "utf8");
}

// Read notes from storage.
function readNotes() {
  try {
    const data = fs.readFileSync(DATA_FILE, "utf8");
    const notes = JSON.parse(data);

    return Array.isArray(notes) ? notes : [];
  } catch (error) {
    console.error("Error reading notes:", error.message);
    throw new Error("Unable to read notes storage.");
  }
}

// Save notes to storage.
function saveNotes(notes) {
  fs.writeFileSync(
    DATA_FILE,
    JSON.stringify(notes, null, 2),
    "utf8"
  );
}

// Validate and prepare note information.
function prepareNote(body, existingNote = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid note data." };
  }

  const title =
    body.title !== undefined ? body.title : existingNote.title;

  if (typeof title !== "string" || !title.trim()) {
    return { error: "A note title is required." };
  }

  if (title.trim().length > 150) {
    return { error: "Title cannot exceed 150 characters." };
  }

  const content =
    body.content !== undefined
      ? body.content
      : existingNote.content || "";

  if (typeof content !== "string") {
    return { error: "Note content must be text." };
  }

  if (content.length > 50000) {
    return { error: "Note content is too long." };
  }

  const tags =
    body.tags !== undefined
      ? body.tags
      : existingNote.tags || [];

  if (
    !Array.isArray(tags) ||
    !tags.every(tag => typeof tag === "string" && tag.trim().length <= 40)
  ) {
    return { error: "Tags must be an array of valid text values." };
  }

  const colour =
    body.colour !== undefined
      ? body.colour
      : existingNote.colour || "yellow";

  if (typeof colour !== "string" || colour.length > 30) {
    return { error: "Invalid note colour." };
  }

  const pinned =
    body.pinned !== undefined
      ? body.pinned
      : existingNote.pinned || false;

  if (typeof pinned !== "boolean") {
    return { error: "Pinned must be true or false." };
  }

  return {
    note: {
      title: title.trim(),
      content,
      tags: [...new Set(tags.map(tag => tag.trim()).filter(Boolean))],
      colour,
      pinned
    }
  };
}

// Health check.
app.get("/health", (req, res) => {
  res.json({
    status: "success",
    message: "NoteNest backend is running!"
  });
});

// GET: Retrieve all notes.
app.get("/notes", (req, res) => {
  try {
    const notes = readNotes();

    notes.sort((a, b) => {
      if (a.pinned !== b.pinned) {
        return Number(b.pinned) - Number(a.pinned);
      }

      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    res.json({
      success: true,
      count: notes.length,
      notes
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// POST: Create a new note.
app.post("/notes", (req, res) => {
  try {
    const result = prepareNote(req.body);

    if (result.error) {
      return res.status(400).json({
        success: false,
        message: result.error
      });
    }

    const notes = readNotes();
    const now = new Date().toISOString();

    const newNote = {
      id: randomUUID(),
      ...result.note,
      createdAt: now,
      updatedAt: now
    };

    notes.push(newNote);
    saveNotes(notes);

    io.emit("note:created", newNote);

    res.status(201).json({
      success: true,
      message: "Note created successfully.",
      note: newNote
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// PUT: Update an existing note.
app.put("/notes/:id", (req, res) => {
  try {
    const notes = readNotes();
    const index = notes.findIndex(
      note => note.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({
        success: false,
        message: "Note not found."
      });
    }

    const result = prepareNote(req.body, notes[index]);

    if (result.error) {
      return res.status(400).json({
        success: false,
        message: result.error
      });
    }

    const updatedNote = {
      ...notes[index],
      ...result.note,
      updatedAt: new Date().toISOString()
    };

    notes[index] = updatedNote;
    saveNotes(notes);

    io.emit("note:updated", updatedNote);

    res.json({
      success: true,
      message: "Note updated successfully.",
      note: updatedNote
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// DELETE: Remove a note.
app.delete("/notes/:id", (req, res) => {
  try {
    const notes = readNotes();
    const index = notes.findIndex(
      note => note.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({
        success: false,
        message: "Note not found."
      });
    }

    const deletedNote = notes[index];

    notes.splice(index, 1);
    saveNotes(notes);

    io.emit("note:deleted", {
      id: deletedNote.id
    });

    res.json({
      success: true,
      message: "Note deleted successfully.",
      id: deletedNote.id
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Handle malformed JSON and other request errors.
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request."
    });
  }

  console.error(error);

  res.status(500).json({
    success: false,
    message: "An unexpected server error occurred."
  });
});

// Socket.IO connection.
io.on("connection", socket => {
  console.log("A browser connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("A browser disconnected:", socket.id);
  });
});

// Start the server.
server.listen(PORT, () => {
  console.log("----------------------------------");
  console.log("       NOTENEST BACKEND");
  console.log("----------------------------------");
  console.log(`Server running on port ${PORT}`);
  console.log(`Health check: /health`);
  console.log(`Notes API: /notes`);
  console.log("----------------------------------");
});
