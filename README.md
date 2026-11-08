
# Open Certification Training

Open Certification Training is a web application designed to help users prepare for IT certification exams through practice questions and progress tracking.

The application is built using React, TypeScript, and Vite.

## Requirements

Before running the website, install the following:

- [Node.js](https://nodejs.org/)
- [Git](https://git-scm.com/)
- [Visual Studio Code](https://code.visualstudio.com/) (recommended)

## Installation

### 1. Clone the Repositories

Open a terminal and create a project folder:

```bash
mkdir project2
cd project2
```

Clone the Network+ repository containing the practice questions:

```bash
git clone https://github.com/Open-Certification-Training/network-plus.git
```

Clone the web application repository:

```bash
git clone https://github.com/Open-Certification-Training/web-app.git
```

Both repositories should be located inside the same project folder:

```text
project2/
├── network-plus/
└── web-app/
```

### 2. Install Dependencies

Navigate into the web application folder:

```bash
cd web-app
```

Install the required dependencies:

```bash
npm install
```

If Windows PowerShell blocks npm scripts, use:

```powershell
npm.cmd install
```

### 3. Question Synchronization

The website uses practice questions from the `network-plus` repository.

Question synchronization is handled automatically by the following scripts in `package.json`:

```json
"predev": "node scripts/sync-questions.mjs",
"prebuild": "node scripts/sync-questions.mjs"
```

These scripts run automatically before starting the development server or building the website.

You do not need to run a separate synchronization command.

**Note:** The expected project layout places `network-plus` and `web-app` in the same parent directory.

### 4. Start the Website

From the `web-app` directory, run:

```bash
npm run dev
```

If Windows PowerShell blocks npm scripts, use:

```powershell
npm.cmd run dev
```

The application will automatically synchronize the question files before starting the Vite development server.

The terminal will display a local URL, typically:

```text
http://localhost:5173/
```

Open the URL in your browser to access the website.

---

## Updating the Question Data

When new practice questions are added to the Network+ repository, update your local copy.

### 1. Navigate to Network+

From the `web-app` directory:

```bash
cd ../network-plus
```

### 2. Pull the Latest Changes

Run:

```bash
git pull
```

This downloads the latest changes from the Network+ repository into your local copy.

### 3. Return to the Web Application

Run:

```bash
cd ../web-app
```

### 4. Restart the Website

If the development server is running, stop it using `Ctrl + C`.

Then run:

```bash
npm run dev
```

Or on Windows PowerShell:

```powershell
npm.cmd run dev
```

The application will automatically synchronize the updated questions before starting.

---

## Building the Website

To create a production build, navigate to the `web-app` directory and run:

```bash
npm run build
```

On Windows PowerShell:

```powershell
npm.cmd run build
```

The build process automatically synchronizes the questions, checks the TypeScript code, and builds the application using Vite.

The production-ready website files will be generated in the `dist` directory.

---

## Previewing the Production Build

After building the website, run:

```bash
npm run preview
```

On Windows PowerShell:

```powershell
npm.cmd run preview
```

Open the URL displayed in the terminal to preview the production build.

---

## Additional Commands

| Command | Description |
|---------|-------------|
| `npm install` | Installs project dependencies |
| `npm run dev` | Syncs questions and starts the development server |
| `npm run build` | Syncs questions and builds the production website |
| `npm run preview` | Previews the production build |
| `npm run lint` | Runs ESLint to check the code |
| `git pull` | Downloads the latest changes from the current repository |

