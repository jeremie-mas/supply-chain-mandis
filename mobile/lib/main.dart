import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';

import 'core/app_state.dart';
import 'core/theme.dart';
import 'screens/login_screen.dart';
import 'screens/shell.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('fr_FR');
  final state = AppState();
  await state.init();
  runApp(ChangeNotifierProvider.value(value: state, child: const MandisApp()));
}

class MandisApp extends StatelessWidget {
  const MandisApp({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    return MaterialApp(
      title: "Mandi's Africa Network",
      debugShowCheckedModeBanner: false,
      theme: buildTheme(state.brand, Brightness.light),
      darkTheme: buildTheme(state.brand, Brightness.dark),
      themeMode: state.themeMode,
      locale: const Locale('fr', 'FR'),
      supportedLocales: const [Locale('fr', 'FR')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: !state.ready
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : state.isAuthenticated
              ? Shell(key: ValueKey(state.user!.id))
              : const LoginScreen(),
    );
  }
}
