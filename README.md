# WardVR — Sinais Vitais do Paciente (WebXR para Meta Quest 2)

Uma experiência VR em Three.js + WebXR desenvolvida para Meta Quest 2 (com modo de visualização no Desktop). Fique ao lado do leito hospitalar, pegue o **Termômetro**, o **Medidor de Pressão** e o **Monitor Cardíaco** na mesa de instrumentos e utilize cada um no paciente para registrar seus sinais vitais no monitor de ECG ao vivo.

## Funcionalidades

- **3 Instrumentos Médicos Interativos** na mesa ao lado:
  - **Termômetro** → Aplicar na **Testa** do paciente (`°C`)
  - **Medidor de Pressão** → Aplicar no **Braço Esquerdo** do paciente (`SYS/DIA mmHg`)
  - **Monitor Cardíaco** → Aplicar no **Peito** do paciente (`BPM` + traçado de ECG em tempo real)
- **Controles no Quest 2 VR**:
  - **Pegar direto** (aproxime a mão do item) ou **Pegar à distância com laser** (aponte o raio para o item) usando **Grip** ou **Gatilho**.
  - **Toque rápido ou segurar**: segure o Gatilho/Grip para carregar, ou dê um toque rápido para travar o item na mão.
  - **Proximidade ou Aplicação por Raio**: segure o instrumento na área brilhante do paciente (ou aponte o laser e segure o Gatilho) até o anel de progresso completar.
  - **Locomoção nos Analógicos**: analógico esquerdo movimenta pela sala; analógico direito gira em passos de 30°.
  - **Retorno Háptico e Áudio Procedural**: vibração nos controles, bipes do termômetro, bombeamento do medidor de pressão e som de batimento cardíaco (`tum-tá`).
  - **Vários Pacientes**: clique em **PRÓXIMO PACIENTE** abaixo do monitor em VR (ou no HUD) para atender novos casos.
- **Controles no Modo Desktop**:
  - Clique e arraste para olhar ao redor, `WASD` / Setas para andar.
  - Clique em um instrumento na mesa para pegá-lo e depois clique na área brilhante do paciente para medir (`R` devolve o item, `N` próximo paciente).

## Executando no Meta Quest 2

O WebXR exige um **contexto seguro (HTTPS)** ou `localhost`. Este projeto usa `@vitejs/plugin-basic-ssl` para servir HTTPS automaticamente com `npm run dev`.

### Opção 1: Via Wi-Fi Local (Mais simples)
1. Inicie o servidor de desenvolvimento no seu Mac:
   ```bash
   npm run dev
   ```
2. Anote a URL **Network** exibida pelo Vite (ex.: `https://192.168.0.7:5173`).
3. Abra o **Meta Quest Browser** no seu Quest 2 e acesse essa URL `https://...`.
4. Aceite o aviso de certificado autoassinado (`Avançado` → `Prosseguir`).
5. Clique em **ENTRAR EM VR**.

### Opção 2: Via Cabo USB (`adb reverse`, sem aviso de certificado)
1. Conecte o Quest 2 via USB com o Modo Desenvolvedor ativado.
2. Redirecione a porta `5173` do headset para o seu Mac:
   ```bash
   adb reverse tcp:5173 tcp:5173
   ```
3. Acesse `https://localhost:5173` no Meta Quest Browser e clique em **ENTRAR EM VR**.
