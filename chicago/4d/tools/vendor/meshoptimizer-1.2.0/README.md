# meshoptimizer 1.2.0

The [npm release](https://registry.npmjs.org/meshoptimizer/-/meshoptimizer-1.2.0.tgz) from [meshoptimizer](https://github.com/zeux/meshoptimizer) supplies the offline mesh simplifier used by `tools/build_landmark_detail.mjs`. The viewer does not import it.

`meshopt_simplifier.mjs` is the byte-identical `package/meshopt_simplifier.js` with an explicit ECMAScript module extension. Its SHA-256 is `c77634874ca565e1445bbb140c1a626ae8f4c71d7fa69e332806955fb1337824`. The release includes the [MIT license](LICENSE.md).

When upgrading, verify the release, keep the license with the module, update the builder import and review the rebuilt detail levels in the landmark rooms.
