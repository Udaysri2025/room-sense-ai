# Room Sense AI

> **See. Understand. Organize. Improve.**

Room Sense AI is an AI-powered room intelligence platform that helps people understand, organize, and improve their living and working spaces. It analyzes room images, identifies visible objects and areas that may need attention, evaluates cleanliness and organization separately, and provides practical recommendations informed by each user's room preferences.

**Live application:** https://roomsenseai.ai.studio  
**GitHub repository:** https://github.com/Udaysri2025/room-sense-ai

---
## Application Preview

### Dashboard & Scan Report
![Room Sense AI Dashboard](./screenshots/P1.png)

### Detected Objects & Spatial Map
![AI Room Analysis](./screenshots/P2.png)

### Recognized Items (Organized or Misplaced)
![Room Analysis Report](./screenshots/P3.png)

### Suggestions & Maintenance Plan
![Room Memory](./screenshots/P4.png)
---

## The Problem

Keeping a room clean and organized can be difficult when people are unsure what needs attention, which items are misplaced, or where their belongings should be stored. Generic cleaning reminders do not account for how each person prefers to organize their own space.

Room Sense AI addresses this by turning a room image into actionable, personalized guidance.

## The Solution

Users can capture a room image or upload one for analysis. The application combines on-device computer vision with cloud-based AI reasoning to understand the visible room context, evaluate its condition, and suggest useful next steps.

Its **Room Memory** capability lets users save preferred locations for their belongings. This helps make future recommendations more relevant to the way they actually use and organize their space.

## Key Features

- **AI-powered room analysis:** Analyze a room using a camera capture or an uploaded image.
- **Object detection:** Identify visible room objects and their approximate locations in an image.
- **Separate room scores:** View distinct Cleanliness and Organization scores, alongside an overall assessment.
- **Actionable recommendations:** Receive practical suggestions explaining what needs attention and what action can help.
- **Personalized Room Memory:** Save preferred storage locations and room-specific organization preferences.
- **Cleaning tasks:** Turn identified issues into manageable tasks and track their status.
- **Rooms workspace:** Create and manage different rooms and their individual settings.
- **Progress and scan history:** Review previous analyses and follow changes over time.
- **Hybrid AI architecture:** Use browser-side computer vision for local analysis and Gemini-powered cloud reasoning where available.
- **Quota-aware fallback:** Handle cloud AI quota limitations with a cooldown mechanism and local analysis paths.
- **Privacy controls:** Includes a private on-device mode designed to avoid uploading room photos for analysis.
- **Installable PWA:** Use the responsive application as an installable Progressive Web App on supported devices.
- **Light and dark themes:** Choose the interface appearance that suits you.

## How It Works

1. **Capture or upload:** Select a room and provide an image using the camera or file upload.
2. **Analyze:** The computer-vision pipeline identifies visible objects and image context. Cloud AI can add contextual reasoning when enabled.
3. **Evaluate:** The application presents separate cleanliness and organization assessments, with confidence and visibility limitations taken into account.
4. **Personalize:** Room Memory preferences help the system make recommendations based on the user's preferred item locations.
5. **Take action:** Follow suggested tasks and review progress through scan history.

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Build tooling | Vite |
| Styling | Tailwind CSS |
| UI and motion | Lucide React, Motion |
| Backend | Node.js, Express |
| AI reasoning | Google Gemini API via Google GenAI SDK |
| Computer vision | ONNX-based browser inference and computer-vision processing |
| Data validation | Zod |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| Progressive Web App | Vite PWA plugin, Workbox |

## Architecture

Room Sense AI follows a hybrid edge-and-cloud approach:

- **On-device vision:** Browser-side computer vision supports object detection and image analysis without requiring every operation to depend on a cloud AI request.
- **Cloud reasoning:** The Express backend connects to the Gemini API for contextual room analysis and scan comparison.
- **Quota protection:** Server-side rate limiting and quota cooldown handling help prevent repeated requests when cloud AI limits are reached.
- **Personalized data:** Firebase Authentication and Cloud Firestore support user accounts, room information, preferences, scans, tasks, and progress.
- **PWA experience:** The application includes a web app manifest and service-worker caching for supported install and offline experiences.

The application is designed to retain useful local analysis capabilities when cloud AI is unavailable. Cloud-powered features still require a working network connection and valid server-side credentials.

## Getting Started

### Prerequisites

- Node.js (a current version compatible with the installed Vite and TypeScript dependencies)
- npm
- A Firebase project configured for Authentication and Cloud Firestore
- A Gemini API key for cloud-powered AI features

### 1. Clone the repository

```bash
git clone https://github.com/Udaysri2025/room-sense-ai.git
cd room-sense-ai
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a local `.env` file using the example:

```bash
cp .env.example .env
```

Add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key
```

The server reads this key from the environment. **Never expose your real Gemini API key in frontend code or commit it to GitHub.**

The project also includes `firebase-applet-config.json` for its Firebase client configuration. To run the project with your own Firebase project, configure the Firebase app, Authentication providers, Firestore database, and corresponding client configuration. Review the Firebase security rules before deployment.

### 4. Start the development server

```bash
npm run dev
```

Open the local URL printed in your terminal.

### 5. Build the application

```bash
npm run build
```

### 6. Run the TypeScript check

```bash
npm run lint
```

## Environment Variables

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side credential for Gemini-powered features |
| `APP_URL` | Application URL used by the hosted environment |

The hosted Google AI Studio environment may inject these values through its Secrets and runtime configuration. For local development, configure the values in your local environment as required.

## Privacy and Responsible Use

- Room images may contain personal or sensitive details. Only upload images you are comfortable analyzing.
- The application includes a Private On-Device Only mode intended to keep room images on the device during analysis. Verify the selected mode and network behavior before relying on it for sensitive images.
- Gemini-powered analysis requires sending the relevant image to the server and onward to the configured AI service.
- Firebase security rules are included to restrict access to user-owned application data.
- Room scores are AI-assisted estimates based on visible image evidence. They are not professional cleaning inspections, health assessments, or measurements of germs, bacteria, or invisible dust.
- Results can be affected by lighting, camera angle, image quality, occlusion, and model limitations. Users should review recommendations before acting on them.

## Project Structure

The repository is organized around the following main areas:

```text
room-sense-ai/
├── public/                  # Public assets and static files
├── server/                  # Server-side AI and vision modules
├── src/
│   ├── components/          # Application UI components
│   ├── hooks/               # Authentication and application data hooks
│   ├── lib/                 # Firebase and shared utilities
│   ├── ml/                  # Machine-learning and computer-vision modules
│   └── types/               # TypeScript types
├── .env.example             # Environment variable template
├── firestore.rules          # Firestore security rules
├── server.ts                # Express server and API routes
├── vite.config.ts           # Vite and PWA configuration
└── README.md
```

## Current Development Status

Room Sense AI is an actively developed project. The repository contains the application source, backend services, Firebase security rules, and PWA configuration. Model performance and device compatibility can vary, so computer-vision results should be evaluated on representative rooms and devices before being treated as production-grade measurements.

## Future Scope

- Expand and independently validate room-specific object detection datasets.
- Improve detection across different room types, lighting conditions, camera angles, and clutter levels.
- Refine personalized recommendations through user feedback and corrections.
- Improve cross-device inference performance and accessibility.
- Expand progress insights and room organization guidance.

## Contributing

Suggestions, bug reports, and improvements are welcome. Please open an issue to discuss a significant change before submitting a pull request.

## Acknowledgements

Built with Google AI Studio, Google Gemini, React, Firebase, and open-source developer tools.

---

**Room Sense AI**  
*See. Understand. Organize. Improve.*
