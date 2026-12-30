# Feira Furiosa

Um jogo de arena em 3D, três contra três, para Android. Seis feirantes brigam com o que vendem na barraca: coco, frigideira, sombrinha, espinhos, pipa e suco. Sozinho contra o computador, sem internet, ou online com até cinco amigos. Em português ou inglês.

**[Baixar o APK](https://github.com/VeigaPunk/feira-furiosa/releases/latest)** (Android 8 ou mais novo). Abra o arquivo no celular e permita instalar desta fonte.

*Feira Furiosa is a 3D arena brawler for Android, three against three: six market vendors fight with what they sell. Play alone against the computer, offline, or online with up to five friends, in Portuguese and English. Download the APK from the link above.*

## Como jogar

- O polegar esquerdo anda. O direito mira e atira: um toque rápido mira sozinho no rival mais perto.
- Cada acerto enche o anel do **Super**. Cheio, toque nele.
- **Caixote de Ouro:** leve o caixote até a sua barraca e segure enquanto carrega. O primeiro time a marcar três vence, em até 150 segundos.
- **Última Barraca:** oito feirantes, cada um por si, e a chuva fecha o cerco.
- São três arenas e três níveis de bots. As moedas de cada partida compram melhorias de vida, velocidade e força.
- **Com amigos:** uma pessoa cria a sala e manda o código; as outras entram com ele, cada uma no seu celular. Cabem seis, no mesmo time ou em times rivais, e os bots completam as vagas. Online, ninguém usa melhorias.
- Teclado: setas ou WASD andam, F atira, espaço usa o Super.

## Código

HTML, CSS e JavaScript, com [three.js](https://threejs.org). Os modelos, as arenas e os sons são feitos no código, sem imagens nem arquivos de áudio. `index.html` abre o jogo, `js/` tem os módulos e `vendor/` tem a biblioteca e as fontes. `android/` é o aplicativo, uma WebView com os arquivos deste repositório, que só usa a internet nas salas com amigos.

Numa sala, a partida roda no celular de quem a criou. O servidor público do [PeerJS](https://peerjs.com) apresenta os celulares, e a partida segue direto de um para o outro por WebRTC, com servidores STUN do Google e da Cloudflare para cada um descobrir o próprio endereço. Por isso, quem está na mesma sala pode ver o endereço IP dos outros: jogue com quem você conhece. Não há servidor de passagem: em algumas redes, principalmente de dados móveis, dois celulares podem não conseguir se conectar, e o jogo avisa. Não há conta nem cadastro. `js/room.js` tem as regras da sala, `js/sync.js` a partida pela rede e `js/net.js` a conexão.

```sh
python3 -m http.server                          # jogar no navegador
node tests/room.mjs                             # testes das salas online (Node 22+)
cd android && ./gradlew assembleDebug           # APK de teste (JDK 17+, Android SDK 36)
```

De terceiros: three.js r161 e PeerJS 1.5.5 (licença MIT, em `vendor/three-0.161.0/LICENSE` e `vendor/peerjs-1.5.5/LICENSE`) e as fontes Lilita One, Kalam e Nunito (SIL Open Font License 1.1, em `vendor/fonts/`).

## Como foi feito

Feito com IA, num celular, no [OPD Code](https://veigapunk.dev): o DeepSeek V4.1 Flash escreveu a primeira versão e o Kimi K3.2 Flash cuidou da arte, da jogabilidade e da revisão. As salas online, da versão 1.1.0, foram feitas depois, com o Claude Code.
