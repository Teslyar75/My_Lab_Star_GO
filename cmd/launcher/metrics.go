package main

import (
	"context"
	"math"
	"runtime"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/mem"
	"github.com/shirou/gopsutil/v4/process"
)

const bytesPerGB = 1024.0 * 1024.0 * 1024.0

type MetricsPoint struct {
	Timestamp   int64   `json:"ts"`
	SystemCPU   float64 `json:"systemCpu"`
	ServerCPU   float64 `json:"serverCpu"`
	AppsCPU     float64 `json:"appsCpu"`
	SystemRAMGB float64 `json:"systemRamGb"`
	ServerRAMGB float64 `json:"serverRamGb"`
	AppsRAMGB   float64 `json:"appsRamGb"`
	FreeRAMGB   float64 `json:"freeRamGb"`
	TotalRAMGB  float64 `json:"totalRamGb"`
}

type MetricsRing struct {
	mu     sync.RWMutex
	cap    int
	buf    []MetricsPoint
	start  int
	length int
}

func NewMetricsRing(capacity int) *MetricsRing {
	if capacity <= 0 {
		capacity = 180
	}
	return &MetricsRing{
		cap: capacity,
		buf: make([]MetricsPoint, capacity),
	}
}

func (r *MetricsRing) Push(p MetricsPoint) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.length < r.cap {
		r.buf[(r.start+r.length)%r.cap] = p
		r.length++
		return
	}
	r.buf[r.start] = p
	r.start = (r.start + 1) % r.cap
}

func (r *MetricsRing) Snapshot() []MetricsPoint {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]MetricsPoint, r.length)
	for i := 0; i < r.length; i++ {
		out[i] = r.buf[(r.start+i)%r.cap]
	}
	return out
}

func (r *MetricsRing) Latest() (MetricsPoint, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.length == 0 {
		return MetricsPoint{}, false
	}
	idx := (r.start + r.length - 1) % r.cap
	return r.buf[idx], true
}

func (r *MetricsRing) Len() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.length
}

type PIDProvider interface {
	ManagedPIDs() (serverPID int32, appPIDs []int32)
}

type MetricsCollector struct {
	ring      *MetricsRing
	provider  PIDProvider
	mu        sync.Mutex
	procCache map[int32]*process.Process
	numCPU    float64
}

func NewMetricsCollector(provider PIDProvider, capacity int) *MetricsCollector {
	n := float64(runtime.NumCPU())
	if n < 1 {
		n = 1
	}
	return &MetricsCollector{
		ring:      NewMetricsRing(capacity),
		provider:  provider,
		procCache: make(map[int32]*process.Process),
		numCPU:    n,
	}
}

func (c *MetricsCollector) Ring() *MetricsRing {
	return c.ring
}

func (c *MetricsCollector) Start(ctx context.Context) {
	// Prime system CPU counter so the first real tick has a delta.
	_, _ = cpu.Percent(0, false)
	c.SampleOnce()

	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			c.SampleOnce()
		}
	}
}

func (c *MetricsCollector) SampleOnce() MetricsPoint {
	p := MetricsPoint{
		Timestamp: time.Now().Unix(),
	}

	if pcts, err := cpu.Percent(0, false); err == nil && len(pcts) > 0 {
		p.SystemCPU = clamp(round1(pcts[0]), 0, 100)
	}

	if vm, err := mem.VirtualMemory(); err == nil && vm != nil {
		p.TotalRAMGB = round2(float64(vm.Total) / bytesPerGB)
		p.SystemRAMGB = round2(float64(vm.Used) / bytesPerGB)
		p.FreeRAMGB = round2(float64(vm.Available) / bytesPerGB)
	}

	if c.provider != nil {
		serverPID, appPIDs := c.provider.ManagedPIDs()
		if serverPID > 0 || len(appPIDs) > 0 {
			childrenMap := buildChildrenMap()
			activePIDs := make(map[int32]struct{})

			if serverPID > 0 {
				tree := collectTree(serverPID, childrenMap)
				sCPU, sRAM := c.measurePIDs(tree, activePIDs)
				p.ServerCPU = clamp(round1(sCPU), 0, 100)
				p.ServerRAMGB = round2(sRAM)
			}

			if len(appPIDs) > 0 {
				appTreeSet := make(map[int32]struct{})
				for _, root := range appPIDs {
					for _, pid := range collectTree(root, childrenMap) {
						appTreeSet[pid] = struct{}{}
					}
				}
				appTree := make([]int32, 0, len(appTreeSet))
				for pid := range appTreeSet {
					appTree = append(appTree, pid)
				}
				aCPU, aRAM := c.measurePIDs(appTree, activePIDs)
				p.AppsCPU = clamp(round1(aCPU), 0, 100)
				p.AppsRAMGB = round2(aRAM)
			}

			c.pruneCache(activePIDs)
		} else {
			c.pruneCache(nil)
		}
	}

	c.ring.Push(p)
	return p
}

func (c *MetricsCollector) measurePIDs(pids []int32, active map[int32]struct{}) (totalCPU float64, totalRAMGB float64) {
	c.mu.Lock()
	defer c.mu.Unlock()

	for _, pid := range pids {
		active[pid] = struct{}{}
		proc, ok := c.procCache[pid]
		if !ok {
			var err error
			proc, err = process.NewProcess(pid)
			if err != nil {
				continue
			}
			c.procCache[pid] = proc
		}
		if pct, err := proc.Percent(0); err == nil && !math.IsNaN(pct) && pct >= 0 {
			totalCPU += pct / c.numCPU
		}
		if mi, err := proc.MemoryInfo(); err == nil && mi != nil {
			totalRAMGB += float64(mi.RSS) / bytesPerGB
		}
	}
	return totalCPU, totalRAMGB
}

func (c *MetricsCollector) pruneCache(active map[int32]struct{}) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(active) == 0 {
		clear(c.procCache)
		return
	}
	for pid := range c.procCache {
		if _, ok := active[pid]; !ok {
			delete(c.procCache, pid)
		}
	}
}

func buildChildrenMap() map[int32][]int32 {
	procs, err := process.Processes()
	if err != nil {
		return nil
	}
	children := make(map[int32][]int32, len(procs))
	for _, pr := range procs {
		ppid, err := pr.Ppid()
		if err != nil || ppid <= 0 {
			continue
		}
		children[ppid] = append(children[ppid], pr.Pid)
	}
	return children
}

func collectTree(root int32, children map[int32][]int32) []int32 {
	if root <= 0 {
		return nil
	}
	visited := make(map[int32]struct{})
	queue := []int32{root}
	var result []int32
	for len(queue) > 0 {
		pid := queue[0]
		queue = queue[1:]
		if _, seen := visited[pid]; seen {
			continue
		}
		visited[pid] = struct{}{}
		result = append(result, pid)
		if children != nil {
			for _, child := range children[pid] {
				if _, seen := visited[child]; !seen {
					queue = append(queue, child)
				}
			}
		}
	}
	return result
}

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func clamp(v, lo, hi float64) float64 {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}
