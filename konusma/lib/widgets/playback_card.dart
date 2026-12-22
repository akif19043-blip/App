import 'package:material_ui/material_ui.dart';

import '../services/player.dart';

String formatDuration(Duration d) =>
    '${d.inMinutes}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

/// Son kaydı dinlemek için oynat/duraklat düğmesi ve konum çubuğu.
class PlaybackCard extends StatelessWidget {
  const PlaybackCard({
    super.key,
    required this.player,
    required this.length,
    required this.onPlay,
  });

  final SpeechPlayer player;

  /// Çalmaya başlamadan önce; örnek okumayı susturmak için.
  final VoidCallback onPlay;

  /// Kaydın süresi. Oynatıcıdan sorulmaz: tarayıcı kayıtlarında süre bilgisi
  /// dosyada bulunmuyor.
  final Duration length;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(8, 12, 20, 12),
        child: Row(
          children: [
            StreamBuilder<bool>(
              stream: player.playing,
              initialData: false,
              builder: (context, snapshot) {
                final playing = snapshot.data!;
                return IconButton(
                  iconSize: 40,
                  tooltip: playing ? 'Duraklat' : 'Dinle',
                  icon: Icon(playing ? Icons.pause_circle : Icons.play_circle),
                  onPressed: playing
                      ? player.pause
                      : () {
                          onPlay();
                          player.play();
                        },
                );
              },
            ),
            Expanded(
              child: StreamBuilder<Duration>(
                stream: player.position,
                initialData: Duration.zero,
                builder: (context, snapshot) {
                  final position = snapshot.data! > length
                      ? length
                      : snapshot.data!;
                  return Row(
                    children: [
                      Expanded(
                        child: Slider(
                          max: length.inMilliseconds.toDouble(),
                          value: position.inMilliseconds.toDouble(),
                          onChanged: (ms) =>
                              player.seek(Duration(milliseconds: ms.round())),
                        ),
                      ),
                      Text(
                        '${formatDuration(position)} / ${formatDuration(length)}',
                      ),
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
