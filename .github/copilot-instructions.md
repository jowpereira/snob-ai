# GitHub Copilot Repository Instructions - Snob AI

These instructions apply to GitHub Copilot (VS Code Chat and Inline Suggestions) to enforce coding standards on this project.

## 📐 General Code Constraints
- **File Length (Max 300 Lines):** Keep all files under **300 lines of code**. If you generate or modify a file that goes beyond this limit, you must refactor and split the code into smaller, cohesive classes.
- **Paradigm (OOP):** Always design using Object-Oriented Programming (OOP) principles. Define clear interfaces, classes, and encapsulation.
- **Design Patterns:** Use design patterns like **Adapter** (to abstract OpenAI/ElevenLabs API), **Singleton** (for database instances), and **Factory** (for WhatsApp input actions).
- **Performance:** Write highly performant, non-blocking asynchronous code. Ensure connection pooling and cache mechanisms are considered in all database and external API integrations.

## 💻 Language Specifics
- **TypeScript:** Use strict types, interfaces, and avoid the `any` keyword. Use async/await for promises.
- **Python:** Use type hinting, follow PEP 8 standards, and utilize classes for logic encapsulation.
