# Snake Neuroevolution

Simulação de cobrinha treinada com algoritmo genético e rede neural.

## Funcionalidades

- População de cobras controladas por redes neurais evoluindo via seleção por torneio e crossover BLX-α
- 29 inputs sensoriais: raios relativo à direção, vetor da comida, fome, energia, tamanho do corpo
- Saída contínua com zona morta para virar esquerda/direita/reta
- Hall of Fame com os 20 melhores genomas
- Modo teste para carregar e visualizar um modelo salvo
- Visualizador da topologia da rede neural em tempo real
- Logs de treinamento com exportação/importação de modelos

## Como rodar

```bash
npm install
npm run dev
```

## Build

```bash
npx tsc --noEmit && npx vite build
```
