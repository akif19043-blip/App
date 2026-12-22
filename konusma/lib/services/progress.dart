import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Biten dersleri telefonda saklar.
class LessonProgress extends ChangeNotifier {
  LessonProgress._(this._prefs);

  static const _key = 'biten_dersler';

  static Future<LessonProgress> load() async =>
      LessonProgress._(await SharedPreferences.getInstance());

  final SharedPreferences _prefs;

  late final Set<String> _done = {...?_prefs.getStringList(_key)};

  bool isDone(String lessonId) => _done.contains(lessonId);

  Future<void> markDone(String lessonId) async {
    if (!_done.add(lessonId)) return;
    notifyListeners();
    await _prefs.setStringList(_key, _done.toList());
  }
}
