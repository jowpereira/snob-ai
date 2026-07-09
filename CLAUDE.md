# AI Agent Guidelines for Snob AI

This document establishes the architecture, code quality, and development rules for any AI Coding Assistant (Antigravity, Claude Code, GitHub Copilot, Cursor) working on this repository.

---

## 🛑 Strict Development Constraints

1. **Max File Size Limit (300 Lines):** No single source code file (`.ts`, `.js`, `.py`, `.sql`) may exceed **300 lines**. If a file is reaching this limit, you must refactor, modularize, and extract logic into separate modules or helper classes.
2. **Object-Oriented Programming (OOP):** You must always write code utilizing Object-Oriented principles. Use classes, interfaces, encapsulation, inheritance, and polymorphism. Avoid loose, flat scripts or purely functional setups unless integrating with third-party webhook frameworks.
3. **Generic & Modular Code:** Build components and helper classes with reusability in mind. Prioritize standard Software Design Patterns (e.g., Adapter Pattern for AI APIs, Factory Pattern for message types, Singleton for database/redis connections).
4. **Performance Prioritization:** 
   - Optimize asynchronous code execution (avoid blocking operations, handle I/O concurrently).
   - Use connection pools for databases.
   - Restrict payload sizes.
   - Implement caching strategies for audio generation/API calls.
   - Clean up temporary files (audio buffers) immediately after execution.

---

## 🛠️ Stack & Commands Reference

* **Backend:** Node.js (TypeScript) / Python (FastAPI).
* **Database:** PostgreSQL (Production) / SQLite (Development).
* **AI APIs:** OpenAI (GPT-4o, Whisper), ElevenLabs WebSocket API, local Parselmouth/Praat.

### Development Commands
* Install dependencies: `npm install` or `pip install -r requirements.txt`
* Build project: `npm run build`
* Run development server: `npm run dev`
* Run tests: `npm run test` or `pytest`
