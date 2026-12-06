package network

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/pion/webrtc/v4"
)

type WebRTCPeer struct {
	mu          sync.RWMutex
	connection  *webrtc.PeerConnection
	channel     *webrtc.DataChannel
}

func (peer *WebRTCPeer) Connection() *webrtc.PeerConnection {
	if peer == nil {
		return nil
	}
	return peer.connection
}

func (peer *WebRTCPeer) DataChannel() *webrtc.DataChannel {
	if peer == nil {
		return nil
	}
	peer.mu.RLock()
	defer peer.mu.RUnlock()
	return peer.channel
}

func NewWebRTCPeer(configuration webrtc.Configuration) (*WebRTCPeer, error) {
	connection, err := webrtc.NewPeerConnection(configuration)
	if err != nil {
		return nil, fmt.Errorf("create WebRTC peer: %w", err)
	}
	channel, err := connection.CreateDataChannel("golast-state", nil)
	if err != nil {
		connection.Close()
		return nil, fmt.Errorf("create WebRTC state channel: %w", err)
	}
	return &WebRTCPeer{connection: connection, channel: channel}, nil
}

func NewWebRTCAnswerPeer(configuration webrtc.Configuration) (*WebRTCPeer, error) {
	connection, err := webrtc.NewPeerConnection(configuration)
	if err != nil {
		return nil, fmt.Errorf("create WebRTC answer peer: %w", err)
	}
	return &WebRTCPeer{connection: connection}, nil
}

func (peer *WebRTCPeer) CreateOffer(ctx context.Context) (webrtc.SessionDescription, error) {
	if peer == nil || peer.connection == nil {
		return webrtc.SessionDescription{}, errors.New("WebRTC peer is unavailable")
	}
	if ctx == nil {
		return webrtc.SessionDescription{}, errors.New("WebRTC offer context is nil")
	}
	offer, err := peer.connection.CreateOffer(nil)
	if err != nil {
		return webrtc.SessionDescription{}, fmt.Errorf("create WebRTC offer: %w", err)
	}
	gatheringComplete := webrtc.GatheringCompletePromise(peer.connection)
	if err := peer.connection.SetLocalDescription(offer); err != nil {
		return webrtc.SessionDescription{}, fmt.Errorf("set WebRTC local offer: %w", err)
	}
	select {
	case <-ctx.Done():
		return webrtc.SessionDescription{}, ctx.Err()
	case <-gatheringComplete:
	}
	local := peer.connection.LocalDescription()
	if local == nil {
		return webrtc.SessionDescription{}, errors.New("WebRTC offer gathering completed without a local description")
	}
	return *local, nil
}

func (peer *WebRTCPeer) CreateAnswer(ctx context.Context) (webrtc.SessionDescription, error) {
	if peer == nil || peer.connection == nil {
		return webrtc.SessionDescription{}, errors.New("WebRTC peer is unavailable")
	}
	if ctx == nil {
		return webrtc.SessionDescription{}, errors.New("WebRTC answer context is nil")
	}
	answer, err := peer.connection.CreateAnswer(nil)
	if err != nil {
		return webrtc.SessionDescription{}, fmt.Errorf("create WebRTC answer: %w", err)
	}
	gatheringComplete := webrtc.GatheringCompletePromise(peer.connection)
	if err := peer.connection.SetLocalDescription(answer); err != nil {
		return webrtc.SessionDescription{}, fmt.Errorf("set WebRTC local answer: %w", err)
	}
	select {
	case <-ctx.Done():
		return webrtc.SessionDescription{}, ctx.Err()
	case <-gatheringComplete:
	}
	local := peer.connection.LocalDescription()
	if local == nil {
		return webrtc.SessionDescription{}, errors.New("WebRTC answer gathering completed without a local description")
	}
	return *local, nil
}

func (peer *WebRTCPeer) SetRemoteDescription(description webrtc.SessionDescription) error {
	if peer == nil || peer.connection == nil {
		return errors.New("WebRTC peer is unavailable")
	}
	if err := peer.connection.SetRemoteDescription(description); err != nil {
		return fmt.Errorf("set WebRTC remote description: %w", err)
	}
	return nil
}

func (peer *WebRTCPeer) OnDataChannel(handler func(*webrtc.DataChannel)) error {
	if peer == nil || peer.connection == nil {
		return errors.New("WebRTC peer is unavailable")
	}
	if handler == nil {
		return errors.New("WebRTC data channel handler is required")
	}
	peer.connection.OnDataChannel(func(channel *webrtc.DataChannel) {
		peer.mu.Lock()
		peer.channel = channel
		peer.mu.Unlock()
		handler(channel)
	})
	return nil
}

func (peer *WebRTCPeer) OnSnapshot(handler func([]byte), onError func(error)) error {
	channel := peer.DataChannel()
	if channel == nil {
		return errors.New("WebRTC data channel is unavailable")
	}
	if handler == nil {
		return errors.New("WebRTC snapshot handler is required")
	}
	if onError == nil {
		return errors.New("WebRTC snapshot error handler is required")
	}
	channel.OnMessage(func(message webrtc.DataChannelMessage) {
		if len(message.Data) == 0 || len(message.Data) > MaxSnapshotBytes {
			onError(errors.New("received WebRTC snapshot size is invalid"))
			return
		}
		handler(append([]byte(nil), message.Data...))
	})
	return nil
}

func (peer *WebRTCPeer) SendSnapshot(data []byte) error {
	channel := peer.DataChannel()
	if channel == nil {
		return errors.New("WebRTC data channel is unavailable")
	}
	if len(data) == 0 || len(data) > MaxSnapshotBytes {
		return errors.New("WebRTC snapshot size is invalid")
	}
	if channel.ReadyState() != webrtc.DataChannelStateOpen {
		return errors.New("WebRTC state channel is not open")
	}
	if err := channel.Send(data); err != nil {
		return fmt.Errorf("send WebRTC snapshot: %w", err)
	}
	return nil
}

func (peer *WebRTCPeer) Close() error {
	if peer == nil || peer.connection == nil {
		return nil
	}
	return peer.connection.Close()
}

func DefaultPeerConfiguration() webrtc.Configuration {
	return webrtc.Configuration{
		BundlePolicy:         webrtc.BundlePolicyMaxBundle,
		RTCPMuxPolicy:        webrtc.RTCPMuxPolicyRequire,
		SDPSemantics:         webrtc.SDPSemanticsUnifiedPlan,
		ICECandidatePoolSize: 1,
	}
}

func WaitForDataChannel(ctx context.Context, channel *webrtc.DataChannel) error {
	if channel == nil {
		return errors.New("WebRTC data channel is nil")
	}
	if ctx == nil {
		return errors.New("WebRTC wait context is nil")
	}
	timer := time.NewTicker(10 * time.Millisecond)
	defer timer.Stop()
	for {
		if channel.ReadyState() == webrtc.DataChannelStateOpen {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-timer.C:
		}
	}
}
