
import { useEffect, useMemo, useState } from "react";
import {
  Search, Plus, Pin, PinOff, Pencil, Trash2, X,
  BookOpen, LayoutDashboard, FileText, Download,
  Moon, Sun, Tag, Clock, Sparkles, Eye, Edit3,
  Filter, RefreshCw, Printer, CheckCircle2
} from "lucide-react";
import { io } from "socket.io-client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "https://notenest-backend-6anm.onrender.com";

const COLORS = [
  { name: "lavender", value: "#eee8ff" },
  { name: "blue", value: "#e3f1ff" },
  { name: "pink", value: "#ffe8ef" },
  { name: "yellow", value: "#fff5d9" },
  { name: "sage", value: "#e5f3e8" },
  { name: "peach", value: "#ffeadf" }
];

const EMPTY_NOTE = {
  title: "",
  content: "",
  tags: [],
  colour: "lavender",
  pinned: false
};

function getNoteDate(note) {
  const value = note.updatedAt || note.createdAt;
  if (!value) return "Date unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, options);
  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(data.message || data.error || "Something went wrong.");
  }

  return data;
}

function App() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState("All");
  const [sortBy, setSortBy] = useState("recent");
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_NOTE);
  const [tagInput, setTagInput] = useState("");
  const [preview, setPreview] = useState(false);

  // Load the saved theme when the app opens.
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("notenest-theme") === "dark"
  );

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [connected, setConnected] = useState(false);

  // Remember the selected theme after refresh.
  useEffect(() => {
    localStorage.setItem("notenest-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  // Load notes from the backend.
  async function loadNotes() {
    try {
      const data = await apiRequest(`${API_URL}/notes`);

      const receivedNotes = Array.isArray(data)
        ? data
        : Array.isArray(data.notes)
          ? data.notes
          : [];

      setNotes(receivedNotes);
      setError("");
    } catch (err) {
      setError(err.message || "Cannot connect to NoteNest.");
    } finally {
      setLoading(false);
    }
  }

  // Connect browser tabs using Socket.IO.
  useEffect(() => {
    loadNotes();

    const socket = io(API_URL);

    socket.on("connect", () => {
      setConnected(true);
      setError("");
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("connect_error", () => {
      setConnected(false);
    });

    socket.on("note:created", (note) => {
      setNotes((current) => [
        note,
        ...current.filter((item) => item.id !== note.id)
      ]);
    });

    socket.on("note:updated", (updatedNote) => {
      setNotes((current) =>
        current.map((note) =>
          note.id === updatedNote.id ? updatedNote : note
        )
      );
    });

    socket.on("note:deleted", ({ id }) => {
      setNotes((current) => current.filter((note) => note.id !== id));
    });

    return () => socket.disconnect();
  }, []);

  // Collect unique tags.
  const allTags = useMemo(() => {
    const tags = notes.flatMap((note) =>
      Array.isArray(note.tags) ? note.tags : []
    );

    return ["All", ...new Set(tags)];
  }, [notes]);

  // Search, filter and sort notes.
  const filteredNotes = useMemo(() => {
    let result = [...notes];

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter((note) => {
        const searchableText = [
          note.title,
          note.content,
          ...(note.tags || [])
        ].join(" ").toLowerCase();

        return searchableText.includes(query);
      });
    }

    if (activeTag !== "All") {
      result = result.filter((note) =>
        (note.tags || []).includes(activeTag)
      );
    }

    if (showPinnedOnly) {
      result = result.filter((note) => note.pinned);
    }

    result.sort((a, b) => {
      if (a.pinned !== b.pinned) {
        return Number(b.pinned) - Number(a.pinned);
      }

      if (sortBy === "alphabetical") {
        return (a.title || "").localeCompare(b.title || "");
      }

      return (
        new Date(b.updatedAt || b.createdAt || 0) -
        new Date(a.updatedAt || a.createdAt || 0)
      );
    });

    return result;
  }, [notes, search, activeTag, sortBy, showPinnedOnly]);

  function openNewNote() {
    setEditingId(null);
    setForm({ ...EMPTY_NOTE, tags: [] });
    setTagInput("");
    setPreview(false);
    setError("");
    setModalOpen(true);
  }

  function openEditNote(note) {
    setEditingId(note.id);

    setForm({
      title: note.title || "",
      content: note.content || "",
      tags: Array.isArray(note.tags) ? [...note.tags] : [],
      colour: note.colour || "lavender",
      pinned: Boolean(note.pinned)
    });

    setTagInput("");
    setPreview(false);
    setError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingId(null);
    setForm({ ...EMPTY_NOTE, tags: [] });
    setTagInput("");
    setPreview(false);
  }

  function addTag() {
    const tag = tagInput.trim().replace(/^#/, "");

    if (!tag) return;

    if (tag.length > 40) {
      setError("A tag cannot exceed 40 characters.");
      return;
    }

    if (!form.tags.some(
      (item) => item.toLowerCase() === tag.toLowerCase()
    )) {
      setForm((current) => ({
        ...current,
        tags: [...current.tags, tag]
      }));
    }

    setTagInput("");
    setError("");
  }

  function removeTag(tag) {
    setForm((current) => ({
      ...current,
      tags: current.tags.filter((item) => item !== tag)
    }));
  }

  // Create or update a note.
  async function saveNote(event) {
    event.preventDefault();

    if (!form.title.trim()) {
      setError("Please enter a title for your note.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const url = editingId
        ? `${API_URL}/notes/${editingId}`
        : `${API_URL}/notes`;

      const data = await apiRequest(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          title: form.title.trim()
        })
      });

      const savedNote = data.note;

      if (!savedNote || !savedNote.id) {
        throw new Error("The server did not return the saved note.");
      }

      setNotes((current) => [
        savedNote,
        ...current.filter((note) => note.id !== savedNote.id)
      ]);

      setModalOpen(false);
      setEditingId(null);
      setForm({ ...EMPTY_NOTE, tags: [] });
      setTagInput("");
      setPreview(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Delete a note.
  async function deleteNote(id) {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this note?"
    );

    if (!confirmed) return;

    setDeletingId(id);
    setError("");

    try {
      await apiRequest(`${API_URL}/notes/${id}`, {
        method: "DELETE"
      });

      setNotes((current) =>
        current.filter((note) => note.id !== id)
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  // Pin or unpin a note.
  async function togglePin(note) {
    setError("");

    try {
      const data = await apiRequest(`${API_URL}/notes/${note.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: note.title,
          content: note.content,
          tags: note.tags || [],
          colour: note.colour || "lavender",
          pinned: !note.pinned
        })
      });

      const updatedNote = data.note;

      if (!updatedNote) {
        throw new Error("The server did not return the updated note.");
      }

      setNotes((current) =>
        current.map((item) =>
          item.id === updatedNote.id ? updatedNote : item
        )
      );
    } catch (err) {
      setError(err.message);
    }
  }

  // Download all notes as Markdown.
  function downloadMarkdown() {
    if (!notes.length) {
      setError("There are no notes to export yet.");
      return;
    }

    const markdown = notes.map((note) => {
      const tags = (note.tags || [])
        .map((tag) => `#${tag}`)
        .join(" ");

      return [
        `# ${note.title}`,
        "",
        note.content || "",
        "",
        tags ? `Tags: ${tags}` : "",
        `Created: ${getNoteDate(note)}`
      ].join("\n");
    }).join("\n\n---\n\n");

    const blob = new Blob([markdown], {
      type: "text/markdown;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "NoteNest-All-Notes.md";
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  // Open print dialog to save notes as PDF.
  function exportPDF() {
    if (!notes.length) {
      setError("There are no notes to export yet.");
      return;
    }

    window.print();
  }

  const pinnedCount = notes.filter((note) => note.pinned).length;

  return (
    <div className={`app-shell ${darkMode ? "theme-dark" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <BookOpen size={23} />
          </div>
          <div>
            <h2>NoteNest</h2>
            <span>Your thoughts, beautifully kept.</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <button
          className={`nav-item ${!showPinnedOnly ? "active" : ""}`}
          onClick={() => {
            setShowPinnedOnly(false);
            setActiveTag("All");
            setSearch("");
          }}
        >
          <LayoutDashboard size={19} />
          Dashboard
        </button>

        <button
          className="nav-item"
          onClick={() => {
            setShowPinnedOnly(false);
            setActiveTag("All");
            setSearch("");
          }}
        >
          <FileText size={19} />
          All Notes
          <span className="nav-count">{notes.length}</span>
        </button>

        <button
          className={`nav-item ${showPinnedOnly ? "active" : ""}`}
          onClick={() => {
            setShowPinnedOnly(true);
            setActiveTag("All");
            setSearch("");
          }}
        >
          <Pin size={19} />
          Pinned Notes
          <span className="nav-count">{pinnedCount}</span>
        </button>

        <div className="sidebar-label tag-heading">
          <span>YOUR TAGS</span>
          <Tag size={15} />
        </div>

        <div className="sidebar-tags">
          {allTags.length > 1 ? (
            allTags.slice(1).map((tag) => (
              <button
                key={tag}
                className={`sidebar-tag ${
                  activeTag === tag ? "selected" : ""
                }`}
                onClick={() => {
                  setShowPinnedOnly(false);
                  setActiveTag(activeTag === tag ? "All" : tag);
                }}
              >
                <span className="tag-dot" />
                {tag}
              </button>
            ))
          ) : (
            <p className="muted-small">Your tags will appear here.</p>
          )}
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <Sparkles size={18} />
            <p>Make space for your ideas. One note at a time.</p>
          </div>

          <button
            className="theme-button"
            onClick={() => setDarkMode((value) => !value)}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            {darkMode ? "Light appearance" : "Dark appearance"}
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> Dashboard
          </div>

          <div className="topbar-actions">
            <span className="sync-indicator">
              <span className={connected ? "" : "offline-dot"} />
              {connected ? "Live sync connected" : "Connecting..."}
            </span>

            {/* Visible dark mode toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((value) => !value)}
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "10px 15px",
                borderRadius: "12px",
                border: darkMode
                  ? "1px solid #65547f"
                  : "1px solid #ded6f5",
                background: darkMode ? "#403653" : "#f1edff",
                color: darkMode ? "#ffffff" : "#59418f",
                fontWeight: "700",
                fontSize: "13px",
                cursor: "pointer",
                whiteSpace: "nowrap"
              }}
            >
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
              {darkMode ? "Light Mode" : "Dark Mode"}
            </button>

            <button
              className="icon-button"
              title="Refresh notes"
              onClick={loadNotes}
            >
              <RefreshCw size={18} />
            </button>

            <button className="avatar" title="NoteNest workspace">
              N
            </button>
          </div>
        </header>

        <section className="welcome-section">
          <div>
            <div className="eyebrow">
              <Sparkles size={15} /> YOUR PERSONAL SPACE
            </div>

            <h1>
              A little space for
              <br />
              <span>big ideas.</span>
            </h1>

            <p>
              Capture your thoughts, organise your learning,
              and keep everything in one place.
            </p>
          </div>

          <div className="welcome-art">
            <div className="art-circle circle-one" />
            <div className="art-circle circle-two" />

            <div className="art-paper">
              <BookOpen size={43} />
              <span>Ideas live here</span>
              <div className="paper-lines">
                <i />
                <i />
                <i />
              </div>
            </div>

            <Sparkles className="art-sparkle" size={26} />
          </div>
        </section>

        {error && (
          <div className="error-banner">
            <span>{error}</span>
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X size={17} />
            </button>
          </div>
        )}

        <section className="stats-grid">
          <div className="stat-card stat-lavender">
            <div className="stat-icon">
              <FileText size={20} />
            </div>
            <span>Total notes</span>
            <strong>{notes.length}</strong>
            <small>Notes in your workspace</small>
          </div>

          <div className="stat-card stat-pink">
            <div className="stat-icon">
              <Pin size={20} />
            </div>
            <span>Pinned notes</span>
            <strong>{pinnedCount}</strong>
            <small>Your important thoughts</small>
          </div>

          <div className="stat-card stat-blue">
            <div className="stat-icon">
              <Tag size={20} />
            </div>
            <span>Unique tags</span>
            <strong>{allTags.length - 1}</strong>
            <small>Ways you organise ideas</small>
          </div>
        </section>

        <section className="notes-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">YOUR COLLECTION</div>
              <h2>
                {showPinnedOnly ? "Pinned notes" : "All your notes"}{" "}
                <span>({filteredNotes.length})</span>
              </h2>
              <p>Your ideas, organised just the way you like.</p>
            </div>

            <button className="primary-button" onClick={openNewNote}>
              <Plus size={19} /> Create note
            </button>
          </div>

          <div className="toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your notes..."
              />

              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="toolbar-right">
              <div className="filter-label">
                <Filter size={16} /> Sort
              </div>

              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="recent">Recently updated</option>
                <option value="alphabetical">Alphabetical</option>
              </select>

              <button
                className="icon-button"
                title="Download all notes as Markdown"
                onClick={downloadMarkdown}
              >
                <Download size={18} />
              </button>

              <button
                className="icon-button"
                title="Export notes as PDF"
                onClick={exportPDF}
              >
                <Printer size={18} />
              </button>
            </div>
          </div>

          {activeTag !== "All" && (
            <div className="active-filter">
              Showing tag: <strong>{activeTag}</strong>
              <button onClick={() => setActiveTag("All")}>
                <X size={14} /> Clear
              </button>
            </div>
          )}

          {loading ? (
            <div className="empty-state">
              <RefreshCw className="spin" size={28} />
              <h3>Loading your notes...</h3>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <BookOpen size={34} />
              </div>

              <h3>
                {search || activeTag !== "All" || showPinnedOnly
                  ? "No matching notes"
                  : "Your nest is waiting."}
              </h3>

              <p>
                {search || activeTag !== "All" || showPinnedOnly
                  ? "Try another search or clear your filter."
                  : "Create your first note and give your ideas a home."}
              </p>

              {!search && activeTag === "All" && !showPinnedOnly && (
                <button className="primary-button" onClick={openNewNote}>
                  <Plus size={18} /> Create your first note
                </button>
              )}
            </div>
          ) : (
            <div className="notes-grid">
              {filteredNotes.map((note) => (
                <article
                  key={note.id}
                  className={`note-card note-${note.colour || "lavender"}`}
                >
                  <div className="note-card-top">
                    <span className="note-date">
                      <Clock size={13} />
                      {getNoteDate(note)}
                    </span>

                    <button
                      className={`pin-button ${
                        note.pinned ? "is-pinned" : ""
                      }`}
                      title={note.pinned ? "Unpin note" : "Pin note"}
                      onClick={() => togglePin(note)}
                    >
                      {note.pinned ? (
                        <Pin size={17} />
                      ) : (
                        <PinOff size={17} />
                      )}
                    </button>
                  </div>

                  <h3>{note.title}</h3>

                  <div className="note-preview">
                    {(note.content || "").slice(0, 180)}
                    {(note.content || "").length > 180 ? "..." : ""}
                  </div>

                  <div className="note-card-bottom">
                    <div className="note-tags">
                      {(note.tags || []).map((tag) => (
                        <button
                          key={tag}
                          onClick={() => {
                            setShowPinnedOnly(false);
                            setActiveTag(tag);
                          }}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>

                    <div className="note-actions">
                      <button
                        title="Edit note"
                        onClick={() => openEditNote(note)}
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        title="Delete note"
                        disabled={deletingId === note.id}
                        onClick={() => deleteNote(note.id)}
                      >
                        {deletingId === note.id ? (
                          <RefreshCw className="spin" size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="footer">
          <span>NoteNest · A home for every thought.</span>
          <span>{notes.length} notes saved</span>
        </footer>
      </main>

      {modalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <form className="note-modal" onSubmit={saveNote}>
            <div className="modal-header">
              <div>
                <div className="eyebrow">
                  {editingId ? "REFINE YOUR THOUGHT" : "A NEW THOUGHT"}
                </div>
                <h2>{editingId ? "Edit your note" : "Create a note"}</h2>
              </div>

              <button
                type="button"
                className="icon-button"
                onClick={closeModal}
                aria-label="Close editor"
              >
                <X size={20} />
              </button>
            </div>

            <label className="field-label">Note title</label>

            <input
              className="title-input"
              value={form.title}
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              placeholder="Give your note a title..."
              maxLength={150}
              autoFocus
              required
            />

            <div className="editor-heading">
              <label className="field-label">Your content</label>

              <div className="editor-switch">
                <button
                  type="button"
                  className={!preview ? "selected" : ""}
                  onClick={() => setPreview(false)}
                >
                  <Edit3 size={14} /> Write
                </button>

                <button
                  type="button"
                  className={preview ? "selected" : ""}
                  onClick={() => setPreview(true)}
                >
                  <Eye size={14} /> Preview
                </button>
              </div>
            </div>

            {preview ? (
              <div className="markdown-preview">
                {form.content.trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {form.content}
                  </ReactMarkdown>
                ) : (
                  <span className="muted-small">
                    Nothing to preview yet.
                  </span>
                )}
              </div>
            ) : (
              <textarea
                className="content-input"
                value={form.content}
                onChange={(event) =>
                  setForm({ ...form, content: event.target.value })
                }
                placeholder={
                  "Write your thoughts here...\n\nYou can use Markdown:\n# Heading\n**Bold text**\n- List item"
                }
                rows={8}
              />
            )}

            <label className="field-label">Tags</label>

            <div className="tag-entry">
              <input
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTag();
                  }
                }}
                placeholder="Add a tag and press Enter"
              />

              <button type="button" onClick={addTag}>
                Add
              </button>
            </div>

            <div className="selected-tags">
              {form.tags.map((tag) => (
                <span key={tag}>
                  #{tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove ${tag} tag`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>

            <label className="field-label">Choose a note colour</label>

            <div className="colour-picker">
              {COLORS.map((colour) => (
                <button
                  type="button"
                  key={colour.name}
                  title={colour.name}
                  aria-label={`Choose ${colour.name}`}
                  className={
                    form.colour === colour.name ? "chosen" : ""
                  }
                  style={{ backgroundColor: colour.value }}
                  onClick={() =>
                    setForm({ ...form, colour: colour.name })
                  }
                />
              ))}
            </div>

            <label className="pin-checkbox">
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(event) =>
                  setForm({
                    ...form,
                    pinned: event.target.checked
                  })
                }
              />
              <Pin size={16} /> Pin this note
            </label>

            <div className="modal-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={closeModal}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <RefreshCw className="spin" size={16} />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={17} />
                    {editingId ? "Save changes" : "Save note"}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
