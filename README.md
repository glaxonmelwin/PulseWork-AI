# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

## Node.js API and MongoDB Atlas

The Express API connects to MongoDB Atlas through Mongoose. To configure it:

1. In MongoDB Atlas, create a database user and allow your development IP address under **Network Access**.
2. Copy the Node.js connection string for your cluster.
3. Copy `.env.example` to `.env` and replace the `MONGODB_URI` placeholders with the Atlas connection string. URL-encode special characters in the database user's password.
4. Install the project dependencies with `npm install`.
5. Start the API with `npm run server:dev` (or `npm run server`).

The API starts after a successful database connection. Check `http://localhost:5000/api/health` for the connection status. Keep `.env` private; it is excluded from Git.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
