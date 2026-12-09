
# NoteNest 📝
### A Beautiful Space for Your Ideas

NoteNest is a full-stack note-taking application designed to help users create, organise, edit and manage their notes in one place.

It provides a clean interface, real-time synchronisation and useful productivity features.

## ✨ Features

- Create, edit and delete notes.
- Pin important notes.
- Organise notes using tags.
- Search notes instantly.
- Choose different note colours.
- Markdown editor with live preview.
- Export notes as PDF.
- Download all notes in Markdown format.
- Dark mode and light mode.
- Real-time synchronisation across browser tabs.
- Persistent local storage through a JSON data file.

## 🛠️ Technologies Used

### Frontend
- React
- Vite
- JavaScript
- CSS
- Lucide React
- React Markdown
- Remark GFM
- Socket.IO Client

### Backend
- Node.js
- Express.js
- Socket.IO
- JSON file storage

## 📁 Project Structure

NoteNest/
├── client/
│   ├── public/
│   └── src/
│       ├── App.jsx
│       ├── App.css
│       ├── index.css
│       └── main.jsx
│
├── server/
│   ├── data/
│   └── server.js
│
├── .gitignore
└── README.md

## 🚀 Run Locally

### 1. Clone the repository

git clone https://github.com/ritika150506-cell/NoteNest.git

### 2. Start the backend

Open a terminal:

cd NoteNest/server
npm install
npm run dev

Backend runs at:
http://localhost:5000

### 3. Start the frontend

Open a second terminal:

cd NoteNest/client
npm install
npm run dev

Frontend runs at:
http://localhost:5173

## 🔗 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | /notes | Get all notes |
| POST | /notes | Create a note |
| PUT | /notes/:id | Update a note |
| DELETE | /notes/:id | Delete a note |
| GET | /health | Check backend status |

## 👥 Pair Programming

This project was developed as a pair-programming assignment.

- Ritika
- Priya

Both team members should add their actual contributions before submission.

## 📌 Project Status

Core note management, real-time synchronisation, Markdown preview and export features have been implemented and tested locally.
