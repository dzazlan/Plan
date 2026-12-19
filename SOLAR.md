# Plan · Sun & breeze

Run npm ci and npm run dev for the editor. Run node scripts/solar.test.mjs with Node 24 for the solar tests. The production site uses npm run build.

1. Choose + Room and drag opposite corners. Open Solar and enter your monthly electricity usage, then press Enter or leave the field. Extra AC is for usage missing from your bill.
2. The target is rounded up to whole modules. Each panel contributes rated kW × equivalent peak sun hours × 30 days × (1 − loss fraction). These are editable examples. Generation is independent of billing, battery storage and hourly self-consumption.
3. Generate a flat roof from walls or select an existing roof. The preview compares two axis-aligned grids with 3 cm gaps and a user-defined perimeter reserve. It shows one roof at a time. The grid does not model obstacles, shade, tilted rows, wind loading or safe access.
4. Choose Wiring and place an inverter and distribution board on the plan. The diagram connects the first module to their projected locations. The battery is a placeholder. No electrical circuits or real cable runs are created. Have qualified professionals verify structural capacity, weather sealing, electrical design and utility requirements.
5. Climate compares two wind directions against the map north angle. It checks room occupancy on either side of opening centers along the wind vector. This screening can miss grazing winds, narrow rooms and sheltered walls.

Energy settings travel with project JSON. The solar grid is a sidebar preview and is not included in 3D, takeoffs or PDF exports.
