# WebMesh Align

Web application for aligning 3D meshes in a coordinate system using point selection.

## Features

- Upload 3D meshes (OBJ, STL, PLY formats)
- Select points on mesh to define surfaces for X, Y, and Z axes
- Align mesh to coordinate system (Kabsch algorithm)
- Manual transformation controls (Position & Rotation)
- Export aligned mesh as OBJ
- Visual 3D preview with Three.js

## Deployment

### GitHub Pages (Live Demo)

The project is available on GitHub Pages at:
[https://sphaerox.github.io/WebMeshAlign/](https://sphaerox.github.io/WebMeshAlign/)

### Local Development

1. Install dependencies:
```bash
npm install
```

2. Start the local server:
```bash
npm start
```

3. Open browser and navigate to: `http://localhost:3000`

## How to Use

1. **Upload Mesh** - Click "Choose File" and select your 3D scan file.
2. **Define Surfaces** - Click "Select Surface", then click at least 3 points on the mesh to define a plane.
3. **Assign Axis** - Click "Finish Surface" and choose the axis (X, Y, or Z) you want this surface to align with.
4. **Align** - Click "Align Mesh" once you have defined at least one surface.
5. **Manual Adjustments** - Use the transformation panel to fine-tune the position and rotation.
6. **Export** - Download the aligned mesh as an OBJ file.

## License

MIT
