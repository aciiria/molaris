import { Loader } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { activeDentalModel, legacyDentalModel } from './dentalModelConfig.ts'
import type { DentalModelConfig } from './dentalModelConfig.ts'

interface DentalAsset {
  gltf: GLTF
  plan?: object
  config: DentalModelConfig
  delivery: 'meshopt' | 'standard' | 'legacy'
}

export class DentalAssetLoader extends Loader<DentalAsset> {
  load(
    url: string,
    onLoad: (asset: DentalAsset) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ) {
    const loader = new GLTFLoader(this.manager)
    const config = activeDentalModel
    const loadAsset = async (): Promise<DentalAsset> => {
      if (config.format === 'legacy-scan') {
        return { gltf: await loader.loadAsync(url, onProgress), config, delivery: 'legacy' }
      }
      if (config.contract !== 'molaris-v7') {
        return { gltf: await loader.loadAsync(url, onProgress), config, delivery: 'standard' }
      }
      try {
        const response = await fetch('/clinical/manifest.json')
        if (!response.ok) throw Error('Clinical Core manifest unavailable')
        const plan = await response.json()
        if (plan.version !== 1 || '/clinical/' + plan.base !== url ||
            Object.keys(plan.sites).length !== 32) throw Error('Invalid Clinical Core manifest')
        if (MeshoptDecoder.supported) {
          try {
            loader.setMeshoptDecoder(MeshoptDecoder)
            return { gltf: await loader.loadAsync(url, onProgress), plan, config, delivery: 'meshopt' }
          } catch (error) {
            console.warn('Meshopt failed. Trying standard model.', error)
          }
        }
        return { gltf: await loader.loadAsync(config.standardUrl ?? url, onProgress), plan, config, delivery: 'standard' }
      } catch (error) {
        console.warn('Phase 7 unavailable. Loading the legacy scan.', error)
      }
      return {
        gltf: await loader.loadAsync(legacyDentalModel.url, onProgress),
        config: legacyDentalModel,
        delivery: 'legacy',
      }
    }
    void loadAsset().then(onLoad, onError)
  }
}
