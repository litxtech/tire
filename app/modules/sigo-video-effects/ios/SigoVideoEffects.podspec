Pod::Spec.new do |s|
  s.name             = 'SigoVideoEffects'
  s.version          = '1.0.0'
  s.summary          = 'In-call camera color effects registered into the LiveKit RN WebRTC effect pipeline.'
  s.description      = <<-DESC
    Yerel Expo modülü: CoreImage tabanlı renk ön ayarlarını
    LKRNProcessorProvider kayıtlarına adlandırılmış olarak ekler; efekt
    kamera parçasına JS üzerinden MediaStreamTrack._setVideoEffects ile
    uygulanır.
  DESC
  s.author           = 'LitxTech'
  s.homepage         = 'https://litxtech.com'
  s.license          = { :type => 'MIT' }
  s.source           = { :git => 'https://github.com/litxtech/sigo.git', :tag => s.version.to_s }

  s.platforms        = { :ios => '16.0' }
  s.swift_version    = '5.9'
  s.static_framework = true
  s.source_files     = 'Classes/**/*'

  s.dependency 'ExpoModulesCore'
  # Efekt arayüzü (LKRNVideoFrameProcessorDelegate / LKRNProcessorProvider)
  # ve LKRTC* tipleri bu podlardan gelir.
  s.dependency 'livekit-react-native-webrtc'
end
