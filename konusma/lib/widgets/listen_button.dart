import 'package:material_ui/material_ui.dart';

import '../services/speaker.dart';

/// Metnin örnek okunuşunu dinletir.
class ListenButton extends StatefulWidget {
  const ListenButton({
    super.key,
    required this.speaker,
    required this.text,
    required this.label,
    this.enabled = true,
  });

  final Speaker speaker;
  final String text;
  final String label;
  final bool enabled;

  @override
  State<ListenButton> createState() => _ListenButtonState();
}

class _ListenButtonState extends State<ListenButton> {
  bool _noVoice = false;

  Future<void> _speak() async {
    var ok = false;
    try {
      ok = await widget.speaker.speak(widget.text);
    } catch (error) {
      debugPrint('Seslendirilemedi: $error');
    }
    if (mounted) setState(() => _noVoice = !ok);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        ValueListenableBuilder(
          valueListenable: widget.speaker.speaking,
          builder: (context, speaking, _) {
            final active = speaking == widget.text;
            return OutlinedButton.icon(
              onPressed: !widget.enabled
                  ? null
                  : active
                  ? widget.speaker.stop
                  : _speak,
              icon: Icon(active ? Icons.stop : Icons.volume_up),
              label: Text(active ? 'Durdur' : widget.label),
            );
          },
        ),
        if (_noVoice)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text(
              'Bu cihazda Türkçe ses bulunamadı. Telefonun ayarlarında '
              '"metin okuma" bölümünden indirebilirsin.',
              textAlign: TextAlign.center,
            ),
          ),
      ],
    );
  }
}
