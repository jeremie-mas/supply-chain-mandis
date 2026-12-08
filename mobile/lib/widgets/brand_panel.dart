import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Bloc à la couleur de la marque, avec une grille fine et un halo,
/// comme le panneau de la page de connexion du web.
class BrandPanel extends StatelessWidget {
  const BrandPanel({super.key, required this.child, this.bottomRadius = 28, this.radiusAll});
  final Widget child;
  final double bottomRadius;
  final double? radiusAll;

  @override
  Widget build(BuildContext context) {
    final p = context.primary;
    final shape = radiusAll != null
        ? BorderRadius.circular(radiusAll!)
        : BorderRadius.vertical(bottom: Radius.circular(bottomRadius));
    return ClipRRect(
      borderRadius: shape,
      child: Container(
        width: double.infinity,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color.lerp(p, Colors.white, .06)!, p, Color.lerp(p, Colors.black, .14)!],
          ),
        ),
        child: Stack(
          children: [
            Positioned.fill(child: CustomPaint(painter: _GridPainter())),
            Positioned(
              right: -60,
              top: -70,
              child: Container(
                width: 220,
                height: 220,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(colors: [Colors.white.withValues(alpha: .22), Colors.white.withValues(alpha: 0)]),
                ),
              ),
            ),
            SizedBox(width: double.infinity, child: child),
          ],
        ),
      ),
    );
  }
}

class _GridPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = Colors.white.withValues(alpha: .07)
      ..strokeWidth = 1;
    const step = 28.0;
    for (double x = 0; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (double y = 0; y < size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
