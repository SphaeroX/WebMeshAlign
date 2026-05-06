# WebMesh Align

Web application for aligning 3D meshes in a coordinate system using point selection.

## Features

- Upload 3D meshes (OBJ, STL, PLY formats)
- Select points on mesh to define X, Y, and Z axes
- Align mesh to coordinate system
- Export aligned mesh as OBJ
- Visual 3D preview with Three.js

## Installation

```bash
npm install
```

## Usage

Start the server:
```bash
npm start
```

Open browser and navigate to: `http://localhost:3000`

## How to Use

1. **Upload Mesh** - Click "Choose File" and select your 3D scan file
2. **Define X-Axis** - Click "X-Achse Punkte wählen" then click 2 points on the mesh
3. **Define Y-Axis** - Click "Y-Achse Punkte wählen" then click 2 points on the mesh
4. **Optional Z-Axis** - Click "Z-Achse Punkt wählen" for reference
5. **Align** - Click "Mesh ausrichten" to align the mesh
6. **Export** - Download the aligned mesh as OBJ file

## Deployment

### Deploy to Heroku
```bash
heroku create
git init
git add .
git commit -m "Initial commit"
git push heroku main
```

### Deploy to Render
1. Connect your GitHub repository
2. Set build command: `npm install`
3. Set start command: `npm start`

### Deploy to Vercel
```bash
vercel --prod
```

### Environment Variables
- `PORT` - Server port (default: 3000)

## License

MIT
