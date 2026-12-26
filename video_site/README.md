# Gerador de vídeo com narração

Site gratuito para transformar um roteiro em um vídeo MP4 com narração em português brasileiro e cenas seguidas.

## Como usar

1. Instale as dependências: `python -m pip install -r requirements.txt`.
2. Inicie o site: `python app.py`.
3. Abra o endereço mostrado no terminal.
4. Escreva ou cole o roteiro, escolha a voz e o formato, e clique em **Gerar vídeo**.

## Observações

- A narração usa o serviço online `edge-tts`, com as vozes `pt-BR-AntonioNeural` e `pt-BR-FranciscaNeural`.
- As imagens e a montagem do vídeo são feitas localmente com Pillow e FFmpeg.
- Não é necessário ElevenLabs nem assinatura.
- O serviço de narração depende de conexão e pode variar; não é uma geração ilimitada.
- Para cenas mais claras, separe o roteiro com uma linha em branco entre cada bloco.
