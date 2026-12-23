import { useState } from 'react';
import type { FeatureDef } from '../lib/featureCatalog';

interface PhonePreviewProps {
  features: Record<string, boolean>;
  onToggle: (key: string) => void;
  currentTab: string;
  onTabChange: (tab: string) => void;
}

type Screen = 'profile' | 'discover' | 'messages' | 'notifications' | 'wallet' | 'settings';

export function PhonePreview({ features, onToggle, currentTab, onTabChange }: PhonePreviewProps) {
  const [screen, setScreen] = useState<Screen>('profile');

  const isEnabled = (key: string) => features[key] ?? true;

  function renderProfileScreen() {
    return (
      <div className="sim-screen">
        <div className="sim-header">
          <span className="sim-logo">Sigo</span>
          <span className="sim-title">Profil</span>
        </div>
        <div className="sim-body">
          <div className="sim-profile-header">
            <div className="sim-avatar">SU</div>
            <div className="sim-profile-info">
              <div className="sim-username">@superadmin</div>
              <div className="sim-status">Çevrimiçi</div>
            </div>
          </div>
          <div className="sim-button-grid">
            {isEnabled('profile.edit') && (
              <button className={`sim-btn ${isEnabled('profile.edit') ? '' : 'ghost'}`} onClick={() => onToggle('profile.edit')}>
                Profili düzenle
              </button>
            )}
            {isEnabled('profile.friends') && (
              <button className="sim-btn" onClick={() => onToggle('profile.friends')}>
                Arkadaşlar
              </button>
            )}
            {isEnabled('profile.invite') && (
              <button className="sim-btn" onClick={() => onToggle('profile.invite')}>
                Davet et
              </button>
            )}
            {isEnabled('profile.support') && (
              <button className="sim-btn" onClick={() => onToggle('profile.support')}>
                Destek
              </button>
            )}
            {isEnabled('profile.admin') && (
              <button className="sim-btn sim-btn-primary" onClick={() => onToggle('profile.admin')}>
                Yönetim paneli
              </button>
            )}
            {isEnabled('profile.settings') && (
              <button className="sim-btn" onClick={() => { setScreen('settings'); onTabChange('settings'); }}>
                Ayarlar
              </button>
            )}
            {isEnabled('profile.buy_coins') && (
              <button className="sim-btn" onClick={() => onToggle('profile.buy_coins')}>
                Coin al
              </button>
            )}
            {isEnabled('profile.wallet') && (
              <button className="sim-btn" onClick={() => { setScreen('wallet'); onTabChange('wallet'); }}>
                Cüzdan
              </button>
            )}
            {isEnabled('profile.tasks') && (
              <button className="sim-btn" onClick={() => onToggle('profile.tasks')}>
                Görevler
              </button>
            )}
            {isEnabled('profile.vip') && (
              <button className="sim-btn sim-btn-vip" onClick={() => onToggle('profile.vip')}>
                VIP
              </button>
            )}
            {isEnabled('profile.agency') && (
              <button className="sim-btn" onClick={() => onToggle('profile.agency')}>
                Ajans kısayolu
              </button>
            )}
            {isEnabled('profile.private_photos') && (
              <button className="sim-btn sim-btn-highlight" onClick={() => onToggle('profile.private_photos')}>
                Özel fotoğraf vitrini
              </button>
            )}
            {isEnabled('private_photos.new') && (
              <button className="sim-btn" onClick={() => onToggle('private_photos.new')}>
                Yeni satış oluştur
              </button>
            )}
            {isEnabled('private_photos.collection') && (
              <button className="sim-btn" onClick={() => onToggle('private_photos.collection')}>
                Koleksiyonum
              </button>
            )}
            {isEnabled('private_photos.sales') && (
              <button className="sim-btn" onClick={() => onToggle('private_photos.sales')}>
                Satışlarım
              </button>
            )}
            {isEnabled('profile.level_card') && (
              <button className="sim-btn" onClick={() => onToggle('profile.level_card')}>
                Seviye kartı
              </button>
            )}
            {isEnabled('profile.star_section') && (
              <button className="sim-btn" onClick={() => onToggle('profile.star_section')}>
                STAR bölümü
              </button>
            )}
            {isEnabled('profile.posts') && (
              <button className="sim-btn" onClick={() => onToggle('profile.posts')}>
                Gönderiler
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderDiscoverScreen() {
    return (
      <div className="sim-screen">
        <div className="sim-header">
          <span className="sim-logo">Sigo</span>
          <span className="sim-title">Keşfet</span>
          {isEnabled('discover.search') && <span className="sim-icon">🔍</span>}
        </div>
        <div className="sim-body">
          {isEnabled('discover.coin_chip') && (
            <div className="sim-coin-chip">💰 1,250</div>
          )}
          <div className="sim-tabs">
            {isEnabled('discover.tab_feed') && <button className="sim-tab sim-tab-active">Akış</button>}
            {isEnabled('discover.tab_list') && <button className="sim-tab">Liste</button>}
          </div>
          <div className="sim-filters">
            {isEnabled('discover.filters_button') && <button className="sim-filter-btn">Filtreler</button>}
            {isEnabled('discover.online_filter') && <button className="sim-filter-chip">Çevrimiçi</button>}
            {isEnabled('discover.price_filter') && <button className="sim-filter-chip">Fiyat</button>}
            {isEnabled('discover.vip_filters') && <button className="sim-filter-chip sim-vip">VIP</button>}
          </div>
          <div className="sim-card-list">
            {[1, 2, 3].map((i) => (
              <div key={i} className="sim-card">
                <div className="sim-card-image">📷</div>
                <div className="sim-card-info">
                  <span className="sim-card-name">Kullanıcı {i}</span>
                  {isEnabled('discover.card_call') && <button className="sim-card-call">📞</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function renderMessagesScreen() {
    return (
      <div className="sim-screen">
        <div className="sim-header">
          <span className="sim-logo">Sigo</span>
          <span className="sim-title">Mesajlar</span>
          {isEnabled('messages.compose') && <button className="sim-header-btn">✏️</button>}
        </div>
        <div className="sim-body">
          <div className="sim-segments">
            {isEnabled('messages.segment_chats') && <button className="sim-segment sim-segment-active">Sohbetler</button>}
            {isEnabled('messages.segment_calls') && <button className="sim-segment">Aramalar</button>}
          </div>
          {isEnabled('messages.recent') && (
            <div className="sim-recent-bar">
              <span>Son sohbetler</span>
            </div>
          )}
          <div className="sim-message-list">
            {['Ayşe', 'Mehmet', 'Zeynep'].map((name, i) => (
              <div key={i} className="sim-message-item">
                <div className="sim-message-avatar">{name[0]}</div>
                <div className="sim-message-info">
                  <div className="sim-message-name">{name}</div>
                  <div className="sim-message-preview">Son mesaj...</div>
                </div>
                <div className="sim-message-time">{i + 1}d</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function renderNotificationsScreen() {
    return (
      <div className="sim-screen">
        <div className="sim-header">
          <span className="sim-logo">Sigo</span>
          <span className="sim-title">Bildirimler</span>
          {isEnabled('notifications.settings_button') && <button className="sim-header-btn">⚙️</button>}
        </div>
        <div className="sim-body">
          <div className="sim-notification-list">
            {['Yeni beğeni', 'Mesaj aldınız', 'Profil ziyareti'].map((text, i) => (
              <div key={i} className="sim-notification-item">
                <div className="sim-notification-icon">🔔</div>
                <div className="sim-notification-text">{text}</div>
                <div className="sim-notification-time">{i + 1}s</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function renderWalletScreen() {
    return (
      <div className="sim-screen">
        <div className="sim-header">
          <button className="sim-back-btn" onClick={() => { setScreen('profile'); onTabChange('profile'); }}>←</button>
          <span className="sim-title">Cüzdan</span>
        </div>
        <div className="sim-body">
          <div className="sim-balance-card">
            <div className="sim-balance-label">Bakiye</div>
            <div className="sim-balance-amount">1,250 🪙</div>
          </div>
          <div className="sim-tabs">
            {isEnabled('wallet.tab_overview') && <button className="sim-tab sim-tab-active">Genel</button>}
            {isEnabled('wallet.tab_packages') && <button className="sim-tab">Paketler</button>}
            {isEnabled('wallet.tab_earned') && <button className="sim-tab">Kazanılan</button>}
            {isEnabled('wallet.tab_spent') && <button className="sim-tab">Harcanan</button>}
          </div>
          <div className="sim-action-list">
            {isEnabled('wallet.new_withdrawal') && (
              <button className="sim-action-item">Yeni çekim talebi →</button>
            )}
            {isEnabled('wallet.manage_methods') && (
              <button className="sim-action-item">Ödeme yöntemleri →</button>
            )}
            {isEnabled('wallet.kyc') && (
              <button className="sim-action-item">KYC doğrulama →</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderSettingsScreen() {
    return (
      <div className="sim-screen">
        <div className="sim-header">
          <button className="sim-back-btn" onClick={() => { setScreen('profile'); onTabChange('profile'); }}>←</button>
          <span className="sim-title">Ayarlar</span>
        </div>
        <div className="sim-body">
          <div className="sim-settings-list">
            {isEnabled('settings.language') && <button className="sim-settings-item">Dil seçimi →</button>}
            {isEnabled('settings.appearance') && <button className="sim-settings-item">Görünüm →</button>}
            {isEnabled('settings.sessions') && <button className="sim-settings-item">Oturumlar →</button>}
            {isEnabled('settings.help') && <button className="sim-settings-item">Yardım →</button>}
            {isEnabled('settings.logout') && <button className="sim-settings-item sim-settings-danger">Çıkış yap</button>}
          </div>
        </div>
      </div>
    );
  }

  function renderCurrentScreen() {
    switch (screen) {
      case 'discover': return renderDiscoverScreen();
      case 'messages': return renderMessagesScreen();
      case 'notifications': return renderNotificationsScreen();
      case 'wallet': return renderWalletScreen();
      case 'settings': return renderSettingsScreen();
      default: return renderProfileScreen();
    }
  }

  return (
    <div className="phone-preview">
      <div className="phone-frame">
        <div className="phone-notch">
          <div className="phone-speaker" />
        </div>
        <div className="phone-screen">
          {renderCurrentScreen()}
        </div>
        <div className="phone-home-indicator" />
      </div>
      <div className="phone-nav">
        {isEnabled('tab.discover') && (
          <button className={`phone-nav-item ${currentTab === 'discover' ? 'active' : ''}`} onClick={() => { setScreen('discover'); onTabChange('discover'); }}>
            <span className="phone-nav-icon">🏠</span>
            <span className="phone-nav-label">Keşfet</span>
          </button>
        )}
        {isEnabled('tab.messages') && (
          <button className={`phone-nav-item ${currentTab === 'messages' ? 'active' : ''}`} onClick={() => { setScreen('messages'); onTabChange('messages'); }}>
            <span className="phone-nav-icon">💬</span>
            <span className="phone-nav-label">Mesajlar</span>
          </button>
        )}
        {isEnabled('tab.notifications') && (
          <button className={`phone-nav-item ${currentTab === 'notifications' ? 'active' : ''}`} onClick={() => { setScreen('notifications'); onTabChange('notifications'); }}>
            <span className="phone-nav-icon">🔔</span>
            <span className="phone-nav-label">Bildirimler</span>
          </button>
        )}
        {isEnabled('tab.profile') && (
          <button className={`phone-nav-item ${currentTab === 'profile' ? 'active' : ''}`} onClick={() => { setScreen('profile'); onTabChange('profile'); }}>
            <span className="phone-nav-icon">👤</span>
            <span className="phone-nav-label">Profil</span>
          </button>
        )}
      </div>
    </div>
  );
}
