{{flutter_js}}
{{flutter_build_config}}

// Pas de service worker : au premier chargement, celui de Flutter retéléchargeait en parallèle
// le moteur et l'app (plusieurs Mo), ce qui doublait le temps d'écran vide sur mobile.
// Le navigateur garde quand même les fichiers en cache (ETag), et l'ajout à l'écran d'accueil
// d'iPhone fonctionne sans service worker.
_flutter.loader.load({
  onEntrypointLoaded: async function (engineInitializer) {
    const appRunner = await engineInitializer.initializeEngine();
    await appRunner.runApp();
  },
});
