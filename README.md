# Snake Neuroevolution

Snake simulation trained with genetic algorithm and neural network.

## Features

- Population of snakes controlled by neural networks evolving via tournament selection and BLX-α crossover
- 29 sensory inputs: direction-relative rays, food vector, hunger, energy, body length
- Continuous output with dead zone for turning left/right/straight
- Hall of Fame with top 20 genomes
- Test mode to load and visualize a saved model
- Real-time neural network topology viewer
- Training logs with model export/import
- A lot of bugs

## How to run

```bash
npm install
npm run dev
```

## Build

```bash
npx tsc --noEmit && npx vite build
```
